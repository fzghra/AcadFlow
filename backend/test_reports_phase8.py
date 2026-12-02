"""Rapor testleri yalnızca geçici SQLite kullanır; gerçek veri tabanına bağlanmaz."""
from datetime import date, datetime, timedelta, timezone
import os
import unittest
os.environ.setdefault('DATABASE_URL', 'sqlite://')
from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
import models
from reports_phase8 import build_overview

NOW = datetime(2026, 12, 1, 21, 30, tzinfo=timezone.utc)


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://')
        models.Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add_all([models.User(id=i, full_name=f'Kullanıcı {i}', email=f'u{i}@example.com',
            hashed_password='test-only', is_active=True) for i in range(1, 5)])
        self.db.flush()
        self.db.add_all([models.Project(id=i, title=title, project_type='Araştırma', owner_id=owner)
            for i, title, owner in [(11, 'Alfa', 1), (12, 'Beta', 1), (13, 'Gizli', 3), (14, 'Boş', 1)]])
        self.db.flush()
        self.db.add_all([models.ProjectMember(project_id=p, user_id=u, role=role)
            for p, u, role in [(11,1,'owner'), (11,2,'viewer'), (12,1,'owner'), (13,3,'owner'), (14,1,'owner')]])
        self.db.add_all([models.Task(id=i, project_id=p, title=f'Görev {i}', status=status,
            due_date=due, assignee_id=owner, created_by=owner, parent_task_id=parent,
            created_at=NOW.replace(tzinfo=None)-timedelta(hours=i))
            for i,p,status,due,owner,parent in [
                (101,11,'todo',date(2026,12,1),1,None), (102,11,'in_progress',date(2026,12,2),1,None),
                (103,11,'approved',date(2026,11,20),1,None), (104,11,'in_review',date(2026,12,1),1,None),
                (105,11,'revision_requested',None,1,101), (106,11,'done',date(2026,12,1),1,None),
                (107,11,'in_review',None,1,None), (201,12,'approved',date(2026,12,1),1,None),
                (202,12,'in_review',date(2026,12,3),1,None), (301,13,'in_review',date(2026,11,1),3,None)]])
        self.db.flush()
        self.db.add_all([models.Submission(id=i, task_id=t, submitted_by=owner, version=v,
            status=status, notes='Test teslimi', created_at=NOW.replace(tzinfo=None)-timedelta(minutes=i))
            for i,t,v,status,owner in [(2,104,1,'submitted',1),(1,104,2,'submitted',1),
                (3,103,1,'approved',1),(4,105,1,'submitted',1),(5,105,2,'revision_requested',1),
                (6,201,1,'approved',1),(7,202,1,'submitted',1),(8,301,1,'submitted',3)]])
        self.db.flush()
        self.db.add_all([models.Review(submission_id=3,reviewer_id=1,decision='approved'),
            models.Review(submission_id=5,reviewer_id=1,decision='revision_requested')])
        self.db.add_all([models.Meeting(id=i,project_id=p,created_by=owner,title=f'Toplantı {i}',
            scheduled_at=scheduled,created_at=NOW.replace(tzinfo=None)) for i,p,owner,scheduled in [
                (1,11,1,NOW.replace(tzinfo=None)), (2,11,1,NOW.replace(tzinfo=None)-timedelta(seconds=1)),
                (3,12,1,NOW.replace(tzinfo=None)+timedelta(days=7)), (4,13,3,NOW.replace(tzinfo=None)+timedelta(days=1))]])
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def report(self, user=1, project=None, now=NOW):
        return build_overview(self.db,user,project,now)

    def test_totals_match_stored_tasks_including_subtasks(self):
        r=self.report()
        self.assertEqual(r.project_count,3)
        self.assertEqual((r.totals.tasks.total,r.totals.tasks.open,r.totals.tasks.approved),(9,7,2))
        self.assertEqual(r.totals.completion_percent,22.2)
        self.assertEqual(sum(p.tasks.total for p in r.projects),9)

    def test_latest_versions_counted_once(self):
        s=self.report().totals.submissions
        self.assertEqual((s.total_versions,s.tasks_with_submissions,s.pending_review,s.latest_approved,s.latest_revision_requested),(7,5,2,2,1))

    def test_pending_requires_review_state_and_latest_pending_submission(self):
        self.db.get(models.Task,202).status='in_progress';self.db.commit()
        self.assertEqual(self.report().totals.submissions.pending_review,1)

    def test_project_filter_applies_to_all_report_sections(self):
        r=self.report(project=12)
        self.assertEqual([p.project_id for p in r.projects],[12]);self.assertEqual(r.totals.tasks.total,2)
        self.assertEqual(r.totals.submissions.pending_review,1);self.assertEqual(r.totals.completion_percent,50)
        self.assertEqual(r.overdue_tasks,[]);self.assertTrue(all(item.project_id==12 for item in r.recent_activity))
        self.assertEqual({p.id for p in r.available_projects},{11,12,14})

    def test_unrelated_projects_are_forbidden(self):
        for project in (13,999):
            with self.assertRaises(HTTPException) as caught:self.report(project=project)
            self.assertEqual(caught.exception.status_code,403)

    def test_viewer_only_sees_membership_scope(self):
        r=self.report(user=2)
        self.assertEqual([p.id for p in r.available_projects],[11]);self.assertEqual(r.totals.tasks.total,7)
        self.assertTrue(all(item.project_id==11 for item in r.recent_activity))
        with self.assertRaises(HTTPException):self.report(user=2,project=12)

    def test_no_memberships_means_zero_verified_counts(self):
        r=self.report(user=4)
        self.assertEqual((r.project_count,r.totals.tasks.total,r.totals.completion_percent),(0,0,0))
        self.assertEqual(r.available_projects,[]);self.assertEqual(r.recent_activity,[]);self.assertEqual(r.overdue_tasks,[])

    def test_empty_project_has_zero_counts(self):
        r=self.report(project=14)
        self.assertEqual((r.project_count,r.totals.tasks.total,r.totals.submissions.total_versions),(1,0,0))

    def test_turkey_midnight_due_today_and_approved_rules(self):
        r=self.report()
        self.assertEqual(r.as_of_date,date(2026,12,2));self.assertEqual(r.totals.tasks.overdue,3)
        self.assertEqual({t.id for t in r.overdue_tasks},{101,104,106})
        earlier=self.report(now=NOW-timedelta(hours=2))
        self.assertEqual(earlier.as_of_date,date(2026,12,1));self.assertEqual(earlier.totals.tasks.overdue,0)

    def test_legacy_status_is_not_silently_approved(self):
        self.assertEqual(self.report().totals.tasks.other,1)

    def test_duplicate_memberships_do_not_multiply_counts(self):
        self.db.add(models.ProjectMember(project_id=11,user_id=1,role='owner'));self.db.commit()
        self.assertEqual(self.report().totals.tasks.total,9)
        self.assertEqual(len(self.report().available_projects),3)

    def test_activity_is_scoped_bounded_and_ordered(self):
        items=self.report().recent_activity
        self.assertEqual(len(items),10)
        self.assertTrue(all(item.project_id in (11,12) for item in items))
        self.assertEqual([item.created_at for item in items],sorted([item.created_at for item in items],reverse=True))

    def test_reports_are_read_only_and_query_count_is_bounded(self):
        for i in range(20,40):
            self.db.add(models.Project(id=i,title=f'Ek {i}',project_type='Araştırma',owner_id=1));self.db.flush()
            self.db.add(models.ProjectMember(project_id=i,user_id=1,role='owner'))
        self.db.commit();statements=[]
        def capture(conn,cursor,statement,parameters,context,executemany):statements.append(statement.lstrip().upper())
        event.listen(self.engine,'before_cursor_execute',capture)
        try:r=self.report()
        finally:event.remove(self.engine,'before_cursor_execute',capture)
        self.assertEqual(r.project_count,23);self.assertEqual(len(statements),4)
        self.assertTrue(all(s.startswith(('SELECT','WITH')) for s in statements))
        self.assertFalse(self.db.dirty);self.assertFalse(self.db.new)


if __name__=='__main__':unittest.main(verbosity=2)
