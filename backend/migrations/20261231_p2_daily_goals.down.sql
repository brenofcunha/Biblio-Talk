DELETE FROM reading_goals WHERE goal_type = 'daily';

ALTER TABLE reading_goals
    DROP CONSTRAINT IF EXISTS reading_goals_goal_type_check,
    DROP CONSTRAINT IF EXISTS reading_goals_check;

ALTER TABLE reading_goals
    ADD CONSTRAINT reading_goals_goal_type_check
        CHECK (goal_type IN ('monthly', 'annual')),
    ADD CONSTRAINT reading_goals_check
        CHECK (
            (goal_type = 'monthly' AND goal_month IS NOT NULL)
            OR (goal_type = 'annual' AND goal_month IS NULL)
        );
