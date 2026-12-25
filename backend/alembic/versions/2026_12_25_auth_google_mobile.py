"""Add Google subject identity, verified mobile fields, and SMS OTP tables.

Revision ID: a7c3e91b2d04
Revises: f4ee12002601
Create Date: 2026-12-25 15:30:00.000000+00:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a7c3e91b2d04"
down_revision: Union[str, None] = "f4ee12002601"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("google_sub", sa.String(length=255), nullable=True))
        batch_op.add_column(sa.Column("phone_e164", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("phone_verified_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index("ix_users_google_sub", ["google_sub"], unique=True)
        batch_op.create_index("ix_users_phone_e164", ["phone_e164"], unique=True)

    op.create_table(
        "otp_challenges",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("purpose", sa.String(length=32), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("phone_hash", sa.String(length=64), nullable=False),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_otp_challenges_purpose", "otp_challenges", ["purpose"], unique=False)
    op.create_index("ix_otp_challenges_user_id", "otp_challenges", ["user_id"], unique=False)
    op.create_index("ix_otp_challenges_phone_hash", "otp_challenges", ["phone_hash"], unique=False)

    op.create_table(
        "otp_throttle_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("purpose", sa.String(length=32), nullable=False),
        sa.Column("phone_hash", sa.String(length=64), nullable=True),
        sa.Column("ip_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_otp_throttle_events_phone_hash", "otp_throttle_events", ["phone_hash"], unique=False)
    op.create_index("ix_otp_throttle_events_ip_hash", "otp_throttle_events", ["ip_hash"], unique=False)
    op.create_index("ix_otp_throttle_events_created_at", "otp_throttle_events", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_otp_throttle_events_created_at", table_name="otp_throttle_events")
    op.drop_index("ix_otp_throttle_events_ip_hash", table_name="otp_throttle_events")
    op.drop_index("ix_otp_throttle_events_phone_hash", table_name="otp_throttle_events")
    op.drop_table("otp_throttle_events")

    op.drop_index("ix_otp_challenges_phone_hash", table_name="otp_challenges")
    op.drop_index("ix_otp_challenges_user_id", table_name="otp_challenges")
    op.drop_index("ix_otp_challenges_purpose", table_name="otp_challenges")
    op.drop_table("otp_challenges")

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_phone_e164")
        batch_op.drop_index("ix_users_google_sub")
        batch_op.drop_column("phone_verified_at")
        batch_op.drop_column("phone_e164")
        batch_op.drop_column("google_sub")
