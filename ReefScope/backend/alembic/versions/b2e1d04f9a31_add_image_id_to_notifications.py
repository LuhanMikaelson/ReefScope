"""Add image_id to notifications

Revision ID: b2e1d04f9a31
Revises: a3f8c92d1e47
Create Date: 2026-06-03 00:01:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b2e1d04f9a31'
down_revision: Union[str, Sequence[str], None] = 'a3f8c92d1e47'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('notifications', sa.Column('image_id', sa.String(length=36), nullable=True))
    op.create_index('ix_notifications_image_id', 'notifications', ['image_id'])


def downgrade() -> None:
    op.drop_index('ix_notifications_image_id', table_name='notifications')
    op.drop_column('notifications', 'image_id')
