"""Add rolling free-tier budget receipts."""
from alembic import op
import sqlalchemy as sa

revision = "f4ee12002601"
down_revision = "9a9e8f18628d"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "free_budget_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_free_budget_events_at", "free_budget_events", ["at"])


def downgrade():
    op.drop_table("free_budget_events")
