"""Katılım yanıtları ve toplantı kararlarından aynı projede görev oluşturma."""
from datetime import date, datetime
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
import models


class ParticipantInvite(BaseModel):
    model_config = ConfigDict(extra='forbid')
    user_ids: list[int] = Field(min_length=1)

    @field_validator('user_ids')
    @classmethod
    def valid_ids(cls, value):
        if any(item < 1 for item in value) or len(value) != len(set(value)):
            raise ValueError('Katılımcılar bir kez ve geçerli kimlikleriyle seçilmeli.')
        return value


class ParticipantAnswer(BaseModel):
    model_config = ConfigDict(extra='forbid')
    response: Literal['accepted', 'declined']


class ParticipantResponse(BaseModel):
    id: int
    meeting_id: int
    user_id: int
    full_name: str
    response: Literal['pending', 'accepted', 'declined']
    created_at: datetime
    responded_at: datetime | None


class DecisionCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    content: str = Field(min_length=1)

    @field_validator('content')
    @classmethod
    def content_not_blank(cls, value):
        if not value.strip():
            raise ValueError('Karar metni boş bırakılamaz.')
        return value.strip()


class DecisionTaskCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    title: str = Field(min_length=1)
    expected_output: str = Field(min_length=1)
    assignee_id: int = Field(gt=0)
    due_date: date
    priority: Literal['low', 'medium', 'high', 'critical'] = 'medium'

    @field_validator('title', 'expected_output')
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError('Görev başlığı ve beklenen çıktı boş bırakılamaz.')
        return value.strip()


class DecisionTaskResponse(BaseModel):
    id: int
    project_id: int
    title: str
    status: str
    assignee_id: int | None
    assignee_name: str | None
    due_date: date | None


class MeetingDecisionResponse(BaseModel):
    id: int
    meeting_id: int
    project_id: int
    meeting_title: str
    content: str
    created_by: int
    created_at: datetime
    task: DecisionTaskResponse | None


def register_meeting_routes(app, get_current_user, get_db):
    router = APIRouter(tags=['Faz 6'])

    def member(db, project_id, user_id, writing=False):
        membership = db.query(models.ProjectMember).filter_by(project_id=project_id, user_id=user_id).first()
        if membership is None:
            raise HTTPException(403, 'Bu projeye erişim yetkiniz yok.')
        if writing and membership.role not in ('owner', 'researcher'):
            raise HTTPException(403, 'Bu toplantı işlemini yalnız proje sahibi veya araştırmacı yapabilir.')
        return membership

    def get_meeting(db, meeting_id, user_id, writing=False):
        meeting = db.query(models.Meeting).filter_by(id=meeting_id).first()
        if meeting is None:
            raise HTTPException(404, 'Toplantı bulunamadı.')
        member(db, meeting.project_id, user_id, writing)
        return meeting

    def participant_response(row):
        return ParticipantResponse(id=row.id, meeting_id=row.meeting_id, user_id=row.user_id,
            full_name=row.user.full_name, response=row.response, created_at=row.created_at, responded_at=row.responded_at)

    def decision_response(row):
        task = row.task
        if task is not None and task.project_id != row.meeting.project_id:
            raise HTTPException(409, 'Kararın bağlı olduğu görev farklı bir projede. Kayıt kontrol edilmeli.')
        return MeetingDecisionResponse(id=row.id, meeting_id=row.meeting_id,
            project_id=row.meeting.project_id, meeting_title=row.meeting.title, content=row.content,
            created_by=row.created_by, created_at=row.created_at,
            task=DecisionTaskResponse(id=task.id, project_id=task.project_id, title=task.title,
                status=task.status, assignee_id=task.assignee_id,
                assignee_name=task.assignee.full_name if task.assignee else None, due_date=task.due_date) if task else None)

    @router.get('/api/meetings/{meeting_id}/participants', response_model=list[ParticipantResponse])
    def list_participants(meeting_id: int, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        get_meeting(db, meeting_id, current_user.id)
        rows = db.query(models.MeetingParticipant).filter_by(meeting_id=meeting_id).order_by(models.MeetingParticipant.id).all()
        return [participant_response(row) for row in rows]

    @router.post('/api/meetings/{meeting_id}/participants', response_model=list[ParticipantResponse])
    def invite_participants(meeting_id: int, payload: ParticipantInvite, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        meeting = get_meeting(db, meeting_id, current_user.id, writing=True)
        # Validate the entire invitation before inserting any participant.
        for user_id in payload.user_ids:
            membership = db.query(models.ProjectMember).filter_by(project_id=meeting.project_id, user_id=user_id).first()
            user = db.query(models.User).filter_by(id=user_id, is_active=True).first()
            if membership is None or user is None:
                raise HTTPException(400, 'Davet edilecek herkes bu projenin aktif bir üyesi olmalı.')
        try:
            # Retrying an invitation keeps existing answers intact. The unique key also handles races.
            for user_id in payload.user_ids:
                if db.query(models.MeetingParticipant).filter_by(meeting_id=meeting_id, user_id=user_id).first() is None:
                    db.add(models.MeetingParticipant(meeting_id=meeting_id, user_id=user_id, invited_by=current_user.id))
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, 'Katılımcı listesi değişti. Listeyi yenileyin.')
        return list_participants(meeting_id, current_user, db)

    @router.patch('/api/meetings/{meeting_id}/participants/me', response_model=ParticipantResponse)
    def answer_invitation(meeting_id: int, payload: ParticipantAnswer, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        get_meeting(db, meeting_id, current_user.id)
        participant = db.query(models.MeetingParticipant).filter_by(meeting_id=meeting_id, user_id=current_user.id).first()
        if participant is None:
            raise HTTPException(403, 'Bu toplantıya davetli değilsiniz.')
        participant.response = payload.response
        participant.responded_at = models.utc_now()
        db.commit()
        db.refresh(participant)
        return participant_response(participant)

    @router.get('/api/meetings/{meeting_id}/decisions', response_model=list[MeetingDecisionResponse])
    def list_decisions(meeting_id: int, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        get_meeting(db, meeting_id, current_user.id)
        rows = db.query(models.MeetingDecision).filter_by(meeting_id=meeting_id).order_by(models.MeetingDecision.id).all()
        return [decision_response(row) for row in rows]

    @router.post('/api/meetings/{meeting_id}/decisions', response_model=MeetingDecisionResponse, status_code=201)
    def create_decision(meeting_id: int, payload: DecisionCreate, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        get_meeting(db, meeting_id, current_user.id, writing=True)
        decision = models.MeetingDecision(meeting_id=meeting_id, content=payload.content, created_by=current_user.id)
        db.add(decision)
        db.commit()
        db.refresh(decision)
        return decision_response(decision)

    @router.post('/api/meeting-decisions/{decision_id}/task', response_model=MeetingDecisionResponse)
    def create_decision_task(decision_id: int, payload: DecisionTaskCreate, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        # The decision lock serializes conversion. Task and decision link commit together.
        decision = db.query(models.MeetingDecision).filter_by(id=decision_id).with_for_update().first()
        if decision is None:
            raise HTTPException(404, 'Toplantı kararı bulunamadı.')
        meeting = get_meeting(db, decision.meeting_id, current_user.id, writing=True)
        if decision.task_id is not None:
            return decision_response(decision)
        membership = db.query(models.ProjectMember).filter_by(project_id=meeting.project_id, user_id=payload.assignee_id).first()
        user = db.query(models.User).filter_by(id=payload.assignee_id, is_active=True).first()
        if membership is None or user is None:
            raise HTTPException(400, 'Görevin sorumlusu bu projenin aktif bir üyesi olmalı.')
        try:
            task = models.Task(project_id=meeting.project_id, title=payload.title,
                description=f'Toplantı: {meeting.title}\nKarar #{decision.id}: {decision.content}',
                expected_output=payload.expected_output, priority=payload.priority, due_date=payload.due_date,
                assignee_id=payload.assignee_id, created_by=current_user.id, status='todo', parent_task_id=None)
            db.add(task)
            db.flush()
            decision.task_id = task.id
            db.commit()
            db.refresh(decision)
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, 'Karar görevi kaydedilemedi. Kararı yenileyin.')
        return decision_response(decision)

    @router.get('/api/projects/{project_id}/meeting-actions', response_model=list[MeetingDecisionResponse])
    def list_project_actions(project_id: int, current_user=Depends(get_current_user), db: Session=Depends(get_db)):
        member(db, project_id, current_user.id)
        rows = db.query(models.MeetingDecision).join(models.Meeting).filter(models.Meeting.project_id==project_id,
            models.MeetingDecision.task_id.is_not(None)).order_by(models.MeetingDecision.id.desc()).all()
        return [decision_response(row) for row in rows]

    app.include_router(router)
