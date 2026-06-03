import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def _generate_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    """
    User model representing a registered user in the system.
    Stores authentication details, profile information, and timestamps.
    """
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    username: Mapped[str] = mapped_column(
        String(50), unique=True, nullable=False, index=True
    )
    email: Mapped[str] = mapped_column(
        String(255), unique=True, nullable=False, index=True
    )
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    security_question: Mapped[str] = mapped_column(Text, nullable=False)
    security_answer_hash: Mapped[str] = mapped_column(Text, nullable=False)
    full_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    professional_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    language: Mapped[str] = mapped_column(String(10), default="en")
    avatar: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    hf_token_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    last_login: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_failed_login: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    lockout_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Relationships
    # Adding cascade="all, delete-orphan" ensures that if a user is deleted via the ORM, SQLAlchemy will automatically clean up their projects, mirroring the database-level ondelete="CASCADE"
    projects: Mapped[list["Project"]] = relationship("Project", back_populates="user", cascade="all, delete-orphan")
    images: Mapped[list["ProjectImage"]] = relationship("ProjectImage", back_populates="user", cascade="all, delete-orphan")
    reports: Mapped[list["Report"]] = relationship("Report", back_populates="user", cascade="all, delete-orphan")
    videos: Mapped[list["ProjectVideo"]] = relationship("ProjectVideo", back_populates="user", cascade="all, delete-orphan")


class Project(Base):
    """
    Project model for organizing user tasks, images, and reports.
    Supports hierarchical structuring via parent_id.
    """
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    location: Mapped[str | None] = mapped_column(Text, nullable=True)
    ph: Mapped[float | None] = mapped_column(Float, nullable=True)
    temperature: Mapped[float | None] = mapped_column(Float, nullable=True)
    date_range: Mapped[str | None] = mapped_column(Text, nullable=True)
    health_scoring_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    weights: Mapped[str | None] = mapped_column(Text, nullable=True)
    cover_image: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    image_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="projects")
    parent: Mapped["Project | None"] = relationship("Project", remote_side="[Project.id]", back_populates="sub_projects") # When I access project.parent, the remote target I am looking for is the Project whose id matches my parent_id
    sub_projects: Mapped[list["Project"]] = relationship("Project", back_populates="parent")
    images: Mapped[list["ProjectImage"]] = relationship("ProjectImage", back_populates="project", cascade="all, delete-orphan")
    reports: Mapped[list["Report"]] = relationship("Report", back_populates="project", cascade="all, delete-orphan")
    videos: Mapped[list["ProjectVideo"]] = relationship("ProjectVideo", back_populates="project", cascade="all, delete-orphan")


class ProjectImage(Base):
    """
    ProjectImage model storing raw uploaded images and their thumbnails.
    Contains image metadata, dimensions, and environmental parameters.
    """
    __tablename__ = "project_images"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    blob: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    thumbnail: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    dimensions: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    ph: Mapped[float | None] = mapped_column(Float, nullable=True)
    temperature: Mapped[float | None] = mapped_column(Float, nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    project: Mapped["Project"] = relationship("Project", back_populates="images")
    user: Mapped["User"] = relationship("User", back_populates="images")
    segmentation: Mapped["Segmentation | None"] = relationship("Segmentation", back_populates="image", cascade="all, delete-orphan")


class Segmentation(Base):
    """
    Segmentation model storing machine learning inference results.
    Linked one-to-one with a ProjectImage, containing generated masks and class distributions.
    """
    __tablename__ = "segmentations"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    image_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("project_images.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    compressed_mask: Mapped[str] = mapped_column(Text, nullable=False)
    coverage: Mapped[str] = mapped_column(Text, nullable=False)
    class_distribution: Mapped[str] = mapped_column(Text, nullable=False)
    inference_mode: Mapped[str] = mapped_column(String(10), nullable=False)
    processing_time: Mapped[int] = mapped_column(Integer, nullable=False)
    analyzed_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    image: Mapped["ProjectImage"] = relationship("ProjectImage", back_populates="segmentation")
    user: Mapped["User"] = relationship("User")


class Report(Base):
    """
    Report model representing generated analytical documents for a Project.
    Stores content in various formats (e.g., JSON) along with associated metadata.
    """
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    report_type: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    format: Mapped[str] = mapped_column(String(10), nullable=False, default="json")
    metadata_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    project: Mapped["Project"] = relationship("Project", back_populates="reports")
    user: Mapped["User"] = relationship("User", back_populates="reports")


class ProjectVideo(Base):
    """
    ProjectVideo model storing metadata for uploaded video files.
    Raw and output video bytes are stored on the filesystem, not in SQLite,
    because videos are too large for blob storage. input_path and output_path
    are relative to settings.UPLOAD_DIR.
    """
    __tablename__ = "project_videos"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    # Relative path from settings.UPLOAD_DIR, e.g. "videos/<video_id>/input.mp4"
    input_path: Mapped[str] = mapped_column(Text, nullable=False)
    # Set once processing completes, e.g. "videos/<video_id>/output.mp4"
    output_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    # Original FPS detected by OpenCV
    original_fps: Mapped[float | None] = mapped_column(Float, nullable=True)
    # User-requested sample rate (frames per second to extract)
    sample_fps: Mapped[float] = mapped_column(Float, default=1.0)
    # Duration in seconds
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Total frames in the original video
    total_frames: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Frames actually sampled and processed
    sampled_frame_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Aggregate class stats across all frames, stored as JSON
    aggregate_class_stats: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Task status persisted to survive server restarts
    status: Mapped[str] = mapped_column(String(20), default="pending")
    task_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Relationships
    project: Mapped["Project"] = relationship("Project", back_populates="videos")
    user: Mapped["User"] = relationship("User", back_populates="videos")


class Notification(Base):
    """
    Notification model storing environmental alerts generated during report creation.
    Linked to the project that triggered the alert.
    """
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=_generate_uuid
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_name: Mapped[str] = mapped_column(String(255), nullable=False)
    image_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    subproject_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    subproject_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    alert_type: Mapped[str] = mapped_column(String(50), nullable=False)
    level: Mapped[str] = mapped_column(String(20), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    project: Mapped["Project"] = relationship("Project")
    user: Mapped["User"] = relationship("User")
