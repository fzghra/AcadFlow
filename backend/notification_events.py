"""İletişim modülünün tüketmesi için doğrulanmış olay verisi üretir.

Saf fonksiyonlar: API kaydetmez, e-posta göndermez, kuyruk oluşturmaz.
Çağıran sunucu işlemi üyeliği/yetkiyi denetlemeli ve olayı iş kaydıyla aynı
transaction'da kalıcılaştırmalıdır. İletişim modülü entegrasyonu henüz bağlı değil.
"""
from collections.abc import Mapping
from datetime import date, datetime, timezone
import re

try:
    from .task_deadlines import POLICY_VERSION, task_deadline_state
except ImportError:
    from task_deadlines import POLICY_VERSION, task_deadline_state

EVENT_VERSION = 'acadflow.notification-event.v1'


def _field(row, name):
    return row.get(name) if isinstance(row, Mapping) else getattr(row, name)


def _id(value):
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValueError('Kayıt kimliği pozitif tam sayı olmalı.')
    return value


def _text(value, limit=200):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError('Olay metni geçersiz.')
    return value.strip()


def _time(value, allow_naive=False):
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if not isinstance(value, datetime):
        raise ValueError('Tarih ve saat geçersiz.')
    if value.tzinfo is None or value.utcoffset() is None:
        if not allow_naive:
            raise ValueError('Olay zamanı saat dilimi içermeli.')
        value = value.replace(tzinfo=timezone.utc)  # Existing database timestamps are UTC naive.
    return value.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')


def _date(value):
    if value is None:
        return None
    if isinstance(value, str):
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}', value) is None:
            raise ValueError('Son tarih geçersiz.')
        value = date.fromisoformat(value)
    if isinstance(value, datetime) or not isinstance(value, date):
        raise ValueError('Son tarih yalnız gün içermeli.')
    return value.isoformat()


def _recipients(values, member_ids):
    members = {_id(value) for value in member_ids}
    recipients = sorted({_id(value) for value in values})
    if not recipients or any(value not in members for value in recipients):
        raise ValueError('Alıcı aynı projenin güncel üyesi olmalı.')
    return recipients


def _event(kind, row, resource_type, recipients, member_ids, occurred_at, revision, actor_id, payload):
    resource_id = _id(_field(row, 'id'))
    project_id = _id(_field(row, 'project_id'))
    revision = _text(revision, 100)
    if re.fullmatch(r'[A-Za-z0-9_.-]+', revision) is None:
        raise ValueError('Kalıcı işlem anahtarı geçersiz.')
    return {
        'schema_version': EVENT_VERSION,
        'event_key': f'{kind}:{resource_id}:{revision}',
        'event_type': kind,
        'project_id': project_id,
        'actor_user_id': _id(actor_id) if actor_id is not None else None,
        'resource': {'type': resource_type, 'id': resource_id},
        'recipient_user_ids': _recipients(recipients, member_ids),
        'occurred_at': _time(occurred_at),
        'payload': payload,
    }


def task_assignment_event(task, previous_assignee_id, member_ids, actor_id, occurred_at, operation_id):
    """Yeni atama veya sorumlu değişimi. Değişmeyen sorumlu için olay yok."""
    assignee = _field(task, 'assignee_id')
    if assignee is None or assignee == previous_assignee_id:
        return None
    return _event('task.assigned', task, 'task', [assignee], member_ids, occurred_at, operation_id, actor_id,
        {'title': _text(_field(task, 'title')), 'assignee_id': _id(assignee),
         'due_date': _date(_field(task, 'due_date')), 'status': _text(_field(task, 'status'), 50)})


def meeting_invitation_event(meeting, participant, member_ids, actor_id, occurred_at):
    if _id(_field(participant, 'meeting_id')) != _id(_field(meeting, 'id')):
        raise ValueError('Katılımcı farklı toplantıya ait.')
    return _event('meeting.invited', meeting, 'meeting', [_field(participant, 'user_id')], member_ids,
        occurred_at, f'participant-{_id(_field(participant, "id"))}', actor_id,
        {'title': _text(_field(meeting, 'title')), 'scheduled_at': _time(_field(meeting, 'scheduled_at'), True)})


def meeting_change_event(meeting, recipient_user_ids, member_ids, actor_id, occurred_at, operation_id):
    return _event('meeting.updated', meeting, 'meeting', recipient_user_ids, member_ids, occurred_at,
        operation_id, actor_id,
        {'title': _text(_field(meeting, 'title')), 'scheduled_at': _time(_field(meeting, 'scheduled_at'), True)})


def task_deadline_event(task, member_ids, now):
    """Zamanlayıcı kullanımı: aynı tür/görev/son tarih/Türkiye günü için aynı anahtar."""
    due = _date(_field(task, 'due_date'))
    state = task_deadline_state(_field(task, 'status'), due, now)
    assignee = _field(task, 'assignee_id')
    if state not in {'overdue', 'due_soon'} or assignee is None:
        return None
    try:
        from .task_deadlines import TURKEY_TIME
    except ImportError:
        from task_deadlines import TURKEY_TIME
    day = now.astimezone(TURKEY_TIME).date().isoformat()
    return _event(f'task.{state}', task, 'task', [assignee], member_ids, now, f'{due}.{day}', None,
        {'title': _text(_field(task, 'title')), 'due_date': due, 'status': _text(_field(task, 'status'), 50),
         'deadline_policy_version': POLICY_VERSION})
