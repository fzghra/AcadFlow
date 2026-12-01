"""Faz 6: mevcut toplantı ve görev tablolarına bağlı yeni kayıtlar."""
from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime, timezone


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class MeetingParticipant(Base):
    __tablename__ = 'meeting_participants'
    __table_args__ = (
        UniqueConstraint('meeting_id', 'user_id', name='uq_meeting_participant'),
        CheckConstraint("response IN ('pending', 'accepted', 'declined')", name='ck_meeting_participant_response'),
    )
    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, ForeignKey('meetings.id'), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    invited_by = Column(Integer, ForeignKey('users.id'), nullable=False)
    response = Column(String, nullable=False, default='pending')
    created_at = Column(DateTime, nullable=False, default=utc_now)
    responded_at = Column(DateTime, nullable=True)
    meeting = relationship('Meeting')
    user = relationship('User', foreign_keys=[user_id])


class MeetingDecision(Base):
    __tablename__ = 'meeting_decisions'
    __table_args__ = (UniqueConstraint('task_id', name='uq_meeting_decision_task'),)
    id = Column(Integer, primary_key=True)
    meeting_id = Column(Integer, ForeignKey('meetings.id'), nullable=False, index=True)
    content = Column(Text, nullable=False)
    created_by = Column(Integer, ForeignKey('users.id'), nullable=False)
    created_at = Column(DateTime, nullable=False, default=utc_now)
    task_id = Column(Integer, ForeignKey('tasks.id'), nullable=True)
    meeting = relationship('Meeting')
    task = relationship('Task')
