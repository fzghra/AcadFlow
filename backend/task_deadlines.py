"""Panel ve bildirimler için ortak, tarih tabanlı son tarih ölçütü.

Veritabanı veya gönderim işlemi yapmaz. due_date gününün Türkiye'de sonuna
kadar görev gecikmiş sayılmaz. Aynı davranış fronted/src/utils/taskDeadline.ts'te.
"""
from __future__ import annotations
from datetime import date, datetime, timedelta, timezone
import re

POLICY_VERSION = 'acadflow.deadline.v1'
OPEN_STATUSES = frozenset({'todo', 'in_progress', 'in_review', 'revision_requested'})
TURKEY_TIME = timezone(timedelta(hours=3), 'Europe/Istanbul (UTC+03:00)')


def task_deadline_state(status: str, due_date: str | date | None, now: datetime) -> str:
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError('now saat dilimi içermeli.')
    if status == 'approved':
        return 'closed'
    if status not in OPEN_STATUSES:
        return 'unknown'
    if due_date is None:
        return 'missing'
    if isinstance(due_date, datetime):
        return 'unknown'
    if isinstance(due_date, str):
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}', due_date) is None:
            return 'unknown'
        try:
            due_date = date.fromisoformat(due_date)
        except ValueError:
            return 'unknown'
    if not isinstance(due_date, date):
        return 'unknown'
    remaining = (due_date - now.astimezone(TURKEY_TIME).date()).days
    if remaining < 0:
        return 'overdue'
    return 'due_soon' if remaining <= 2 else 'later'
