"""Üyenin erişebildiği projeler için salt okunur panel ve raporlar."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import and_, case, func, literal, select, union_all
from sqlalchemy.orm import Session
import models

STATUSES = ('todo', 'in_progress', 'in_review', 'revision_requested', 'approved')
TURKEY_TIME = timezone(timedelta(hours=3))


class TaskCounts(BaseModel):
    total: int = Field(ge=0)
    open: int = Field(ge=0)
    approved: int = Field(ge=0)
    overdue: int = Field(ge=0)
    todo: int = Field(ge=0)
    in_progress: int = Field(ge=0)
    in_review: int = Field(ge=0)
    revision_requested: int = Field(ge=0)
    other: int = Field(ge=0)


class SubmissionCounts(BaseModel):
    total_versions: int = Field(ge=0)
    tasks_with_submissions: int = Field(ge=0)
    pending_review: int = Field(ge=0)
    latest_approved: int = Field(ge=0)
    latest_revision_requested: int = Field(ge=0)


class MeetingCounts(BaseModel):
    total: int = Field(ge=0)
    upcoming: int = Field(ge=0)


class ReportCounts(BaseModel):
    tasks: TaskCounts
    submissions: SubmissionCounts
    meetings: MeetingCounts
    completion_percent: float = Field(ge=0, le=100)


class ProjectOption(BaseModel):
    id: int
    title: str
    role: str


class ProjectReport(ReportCounts):
    project_id: int
    title: str
    role: str


class Activity(BaseModel):
    kind: Literal['task', 'submission', 'review', 'meeting']
    id: int
    project_id: int
    title: str
    created_at: datetime


class OverdueTask(BaseModel):
    id: int
    project_id: int
    title: str
    due_date: date
    status: str


class OverviewResponse(BaseModel):
    generated_at: datetime
    as_of_date: date
    report_timezone: Literal['Europe/Istanbul'] = 'Europe/Istanbul'
    selected_project_id: int | None
    available_projects: list[ProjectOption]
    project_count: int
    totals: ReportCounts
    projects: list[ProjectReport]
    recent_activity: list[Activity]
    overdue_tasks: list[OverdueTask]


def build_overview(db: Session, user_id: int, project_id: int | None = None,
                   now: datetime | None = None) -> OverviewResponse:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError('Rapor saati zaman dilimi içermeli.')
    now = now.astimezone(timezone.utc)
    today = now.astimezone(TURKEY_TIME).date()
    # A project appears once even if an older database contains duplicate memberships.
    membership_rows = db.query(models.Project.id, models.Project.title, models.ProjectMember.role).join(
        models.ProjectMember, models.ProjectMember.project_id == models.Project.id
    ).filter(models.ProjectMember.user_id == user_id).order_by(
        models.Project.title, models.Project.id, models.ProjectMember.id
    ).all()
    options = {}
    for row in membership_rows:
        options.setdefault(row.id, ProjectOption(id=row.id, title=row.title, role=row.role))
    if project_id is not None and project_id not in options:
        raise HTTPException(403, 'Bu projenin raporlarına erişim yetkiniz yok.')
    ids = [project_id] if project_id is not None else list(options)
    # Every report query repeats current membership checks; no owner-wide or global fallback.
    scope = select(models.Project.id.label('project_id')).where(
        models.Project.id.in_(ids), models.Project.id.in_(select(models.ProjectMember.project_id).where(
            models.ProjectMember.user_id == user_id))
    ).cte('report_scope')
    task, submission, meeting = models.Task, models.Submission, models.Meeting
    late = and_(task.due_date < today, task.status != 'approved')
    task_counts = select(task.project_id, func.count(task.id).label('task_total'),
        func.sum(case((late, 1), else_=0)).label('overdue'),
        *[func.sum(case((task.status == value, 1), else_=0)).label(value) for value in STATUSES]
    ).join(scope, scope.c.project_id == task.project_id).group_by(task.project_id).cte('task_counts')
    history = select(task.project_id, func.count(submission.id).label('versions')).select_from(submission).join(
        task, task.id == submission.task_id).join(scope, scope.c.project_id == task.project_id
    ).group_by(task.project_id).cte('submission_history')
    # Version is authoritative; id is a deterministic tie-break for legacy duplicate versions.
    ranked = select(submission.id, submission.task_id, submission.status,
        func.row_number().over(partition_by=submission.task_id,
            order_by=(submission.version.desc(), submission.id.desc())).label('position')
    ).join(task, task.id == submission.task_id).join(scope, scope.c.project_id == task.project_id).cte('ranked_submissions')
    latest = select(task.project_id, func.count(ranked.c.id).label('with_submissions'),
        func.sum(case((and_(task.status == 'in_review', ranked.c.status.in_(('submitted', 'in_review'))), 1), else_=0)).label('pending_review'),
        func.sum(case((ranked.c.status == 'approved', 1), else_=0)).label('latest_approved'),
        func.sum(case((ranked.c.status == 'revision_requested', 1), else_=0)).label('latest_revision_requested')
    ).select_from(ranked).join(task, task.id == ranked.c.task_id).where(ranked.c.position == 1).group_by(
        task.project_id).cte('latest_submission_counts')
    meetings = select(meeting.project_id, func.count(meeting.id).label('meeting_total'),
        func.sum(case((meeting.scheduled_at >= now.replace(tzinfo=None), 1), else_=0)).label('upcoming')
    ).join(scope, scope.c.project_id == meeting.project_id).group_by(meeting.project_id).cte('meeting_counts')
    # All counters are computed in one SQL statement, without joins that multiply histories.
    statement = select(models.Project.id, models.Project.title,
        task_counts.c.task_total, task_counts.c.overdue,
        *[task_counts.c[value] for value in STATUSES], history.c.versions,
        latest.c.with_submissions, latest.c.pending_review, latest.c.latest_approved,
        latest.c.latest_revision_requested, meetings.c.meeting_total, meetings.c.upcoming
    ).join(scope, scope.c.project_id == models.Project.id).outerjoin(
        task_counts, task_counts.c.project_id == models.Project.id).outerjoin(
        history, history.c.project_id == models.Project.id).outerjoin(
        latest, latest.c.project_id == models.Project.id).outerjoin(
        meetings, meetings.c.project_id == models.Project.id).order_by(models.Project.title, models.Project.id)
    projects = []
    for row in db.execute(statement).mappings():
        statuses = {value: int(row[value] or 0) for value in STATUSES}
        total = int(row['task_total'] or 0)
        projects.append(ProjectReport(project_id=row['id'], title=row['title'], role=options[row['id']].role,
            tasks=TaskCounts(total=total, open=total-statuses['approved'], overdue=int(row['overdue'] or 0),
                other=total-sum(statuses.values()), **statuses),
            submissions=SubmissionCounts(total_versions=int(row['versions'] or 0),
                tasks_with_submissions=int(row['with_submissions'] or 0), pending_review=int(row['pending_review'] or 0),
                latest_approved=int(row['latest_approved'] or 0), latest_revision_requested=int(row['latest_revision_requested'] or 0)),
            meetings=MeetingCounts(total=int(row['meeting_total'] or 0), upcoming=int(row['upcoming'] or 0)),
            completion_percent=round(statuses['approved']*100/total, 1) if total else 0))
    if project_id is not None and not projects:
        raise HTTPException(403, 'Proje üyeliğiniz değişmiş. Raporları yeniden açın.')
    task_totals = {field: sum(getattr(p.tasks, field) for p in projects) for field in TaskCounts.model_fields}
    submission_totals = {field: sum(getattr(p.submissions, field) for p in projects) for field in SubmissionCounts.model_fields}
    meeting_totals = {field: sum(getattr(p.meetings, field) for p in projects) for field in MeetingCounts.model_fields}
    counts = ReportCounts(tasks=TaskCounts(**task_totals), submissions=SubmissionCounts(**submission_totals),
        meetings=MeetingCounts(**meeting_totals), completion_percent=(round(task_totals['approved']*100/task_totals['total'], 1)
            if task_totals['total'] else 0))
    # Activity describes stored creation/review records, never inferred status-change events.
    def event_columns(kind, model, project_column, title):
        return (literal(kind).label('kind'), model.id.label('id'), project_column.label('project_id'),
                title.label('title'), model.created_at.label('created_at'))
    events = union_all(
        select(*event_columns('task', task, task.project_id, task.title)).join(scope, scope.c.project_id == task.project_id).where(task.created_at.is_not(None)),
        select(*event_columns('submission', submission, task.project_id, task.title)).select_from(submission).join(task,
            task.id == submission.task_id).join(scope, scope.c.project_id == task.project_id).where(submission.created_at.is_not(None)),
        select(*event_columns('review', models.Review, task.project_id, task.title)).select_from(models.Review).join(submission,
            submission.id == models.Review.submission_id).join(task, task.id == submission.task_id).join(scope,
            scope.c.project_id == task.project_id).where(models.Review.created_at.is_not(None)),
        select(*event_columns('meeting', meeting, meeting.project_id, meeting.title)).join(scope,
            scope.c.project_id == meeting.project_id).where(meeting.created_at.is_not(None)),
    ).subquery('report_activity')
    activity = [Activity(**{**dict(row), 'created_at': row['created_at'].replace(tzinfo=timezone.utc)}) for row in db.execute(
        select(events).order_by(events.c.created_at.desc(), events.c.kind, events.c.id.desc()).limit(10)).mappings()]
    overdue = [OverdueTask(**dict(row)) for row in db.execute(select(task.id, task.project_id, task.title, task.due_date, task.status).join(
        scope, scope.c.project_id == task.project_id).where(late).order_by(task.due_date, task.id).limit(10)).mappings()]
    return OverviewResponse(generated_at=now, as_of_date=today, selected_project_id=project_id,
        available_projects=list(options.values()), project_count=len(projects), totals=counts,
        projects=projects, recent_activity=activity, overdue_tasks=overdue)


def register_report_routes(app, get_current_user, get_db):
    router = APIRouter(tags=['Faz 8'])

    @router.get('/api/reports/overview', response_model=OverviewResponse)
    def overview(project_id: int | None = Query(default=None, gt=0),
                 current_user=Depends(get_current_user), db: Session = Depends(get_db)):
        return build_overview(db, current_user.id, project_id)

    app.include_router(router)
