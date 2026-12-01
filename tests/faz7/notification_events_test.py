import json
from datetime import datetime
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend'))
from task_deadlines import task_deadline_state
from notification_events import task_assignment_event, meeting_invitation_event, meeting_change_event, task_deadline_event


class EventsAndDeadlines(unittest.TestCase):
    def setUp(self):
        self.now = datetime.fromisoformat('2026-12-02T12:00:00+00:00')
        self.task = dict(id=3, project_id=41, title='Kaynak Karşılaştırma Tablosu', status='in_progress',
                         assignee_id=2, due_date='2026-12-05')
        self.meeting = dict(id=1, project_id=41, title='Literatür toplantısı', scheduled_at='2026-12-03T11:30:00')
        self.participant = dict(id=5, meeting_id=1, user_id=2)

    def test_shared_deadline_boundary_cases(self):
        for case in json.loads(Path(__file__).with_name('deadline-cases.json').read_text()):
            with self.subTest(case=case['name']):
                now = datetime.fromisoformat(case['now'].replace('Z', '+00:00'))
                self.assertEqual(task_deadline_state(case['status'], case['due_date'], now), case['expected'])

    def test_assignment_uses_authoritative_project_and_only_assignee(self):
        event = task_assignment_event(self.task, None, [1, 2, 3], 1, self.now, 'transaction-301')
        self.assertEqual(event['project_id'], 41)
        self.assertEqual(event['recipient_user_ids'], [2])
        self.assertEqual(event['resource'], {'type': 'task', 'id': 3})
        self.assertEqual(event['payload']['due_date'], '2026-12-05')
        self.assertEqual(event['event_key'], 'task.assigned:3:transaction-301')

    def test_unchanged_or_removed_assignee_does_not_notify(self):
        self.assertIsNone(task_assignment_event(self.task, 2, [1, 2], 1, self.now, 'x'))
        self.task['assignee_id'] = None
        self.assertIsNone(task_assignment_event(self.task, 2, [1, 2], 1, self.now, 'x'))

    def test_cross_project_recipient_is_rejected(self):
        with self.assertRaises(ValueError):
            task_assignment_event(self.task, None, [1, 3], 1, self.now, 'x')

    def test_meeting_invitation_only_notifies_selected_participant_and_is_stable(self):
        first = meeting_invitation_event(self.meeting, self.participant, [1, 2], 1, self.now)
        second = meeting_invitation_event(self.meeting, self.participant, [1, 2], 1, self.now)
        self.assertEqual(first['recipient_user_ids'], [2])
        self.assertEqual(first['event_key'], second['event_key'])
        self.assertEqual(first['payload']['scheduled_at'], '2026-12-03T11:30:00Z')

    def test_wrong_meeting_participant_is_rejected(self):
        self.participant['meeting_id'] = 99
        with self.assertRaises(ValueError):
            meeting_invitation_event(self.meeting, self.participant, [1, 2], 1, self.now)

    def test_reschedule_only_uses_supplied_current_invitees(self):
        event = meeting_change_event(self.meeting, [2, 2], [1, 2, 3], 1, self.now, 'reschedule-10')
        self.assertEqual(event['recipient_user_ids'], [2])
        self.assertEqual(event['event_type'], 'meeting.updated')

    def test_due_soon_and_overdue_use_same_panel_policy_and_daily_keys(self):
        self.task['due_date'] = '2026-12-04'
        event = task_deadline_event(self.task, [1, 2], self.now)
        self.assertEqual(event['event_type'], 'task.due_soon')
        self.assertEqual(event['payload']['deadline_policy_version'], 'acadflow.deadline.v1')
        self.assertEqual(event['event_key'], task_deadline_event(self.task, [1, 2], self.now)['event_key'])
        self.task['due_date'] = '2026-12-01'
        self.assertEqual(task_deadline_event(self.task, [1, 2], self.now)['event_type'], 'task.overdue')

    def test_closed_unassigned_or_later_tasks_do_not_notify(self):
        self.assertIsNone(task_deadline_event(self.task, [1, 2], self.now))
        self.task.update(status='approved', due_date='2020-01-01')
        self.assertIsNone(task_deadline_event(self.task, [1, 2], self.now))
        self.task.update(status='todo', assignee_id=None)
        self.assertIsNone(task_deadline_event(self.task, [1, 2], self.now))

    def test_invalid_time_and_transaction_key_are_rejected(self):
        with self.assertRaises(ValueError):
            task_assignment_event(self.task, None, [1, 2], 1, datetime(2026, 12, 2), 'x')
        with self.assertRaises(ValueError):
            task_assignment_event(self.task, None, [1, 2], 1, self.now, '../unsafe')
        self.task['assignee_id'] = True
        with self.assertRaises(ValueError):
            task_assignment_event(self.task, None, [1, 2], 1, self.now, 'x')


if __name__ == '__main__':
    unittest.main(verbosity=2)
