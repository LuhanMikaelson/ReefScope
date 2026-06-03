"""Unit (white-box) tests for video_service pure helpers.

These probe the per-frame class-stat aggregation math directly, with no DB,
HTTP, or OpenCV involvement."""

from app.services.video_service import aggregate_class_stats


class TestAggregateClassStats:
    def test_empty(self):
        """Verify aggregating no frames yields an empty dict (boundary case)."""
        assert aggregate_class_stats([]) == {}

    def test_averages_across_frames(self):
        """Verify per-class percentages are averaged over the frame count."""
        per_frame = [
            {0: {"name": "water", "percentage": 80.0},
             1: {"name": "coral", "percentage": 20.0}},
            {0: {"name": "water", "percentage": 60.0},
             1: {"name": "coral", "percentage": 40.0}},
        ]
        result = aggregate_class_stats(per_frame)
        assert result[0]["mean_percentage"] == 70.0
        assert result[1]["mean_percentage"] == 30.0
        assert result[0]["name"] == "water"

    def test_missing_class_counts_as_zero(self):
        """Verify a class absent from some frames is averaged over all frames."""
        per_frame = [
            {0: {"name": "water", "percentage": 100.0}},
            {1: {"name": "coral", "percentage": 100.0}},
        ]
        result = aggregate_class_stats(per_frame)
        # Each class appears in only 1 of 2 frames -> mean 50.0
        assert result[0]["mean_percentage"] == 50.0
        assert result[1]["mean_percentage"] == 50.0
