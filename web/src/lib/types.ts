// TypeScript shapes of what the API returns. They mirror the Pydantic models in api/app,
// so if one side changes, change the other in the same pull request.

export type Units = "kg" | "lb";
export type Goal = "strength" | "muscle" | "fat_loss" | "general";

export type User = {
  id: number;
  email: string;
  display_name: string;
  units: Units;
  timezone: string;
  goal: Goal;
};

export const MUSCLE_GROUPS = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "core",
  "forearms",
  "full_body",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "bodyweight",
  "kettlebell",
  "band",
  "other",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Exercise = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  is_custom: boolean;
  created_at: string;
};

export type TemplateExercise = {
  exercise_id: number;
  name: string;
  muscle_group: MuscleGroup;
  position: number;
  target_sets: number;
  target_rep_min: number;
  target_rep_max: number;
};

export type Template = {
  id: number;
  name: string;
  created_at: string;
  exercises: TemplateExercise[];
};

export type WorkoutSet = {
  id: number;
  exercise_id: number;
  exercise_name: string;
  muscle_group: MuscleGroup;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_warmup: boolean;
  completed_at: string;
  client_id?: string | null;
};

export type Workout = {
  id: number;
  template_id: number | null;
  template_name: string | null;
  started_at: string;
  ended_at: string | null;
  notes: string;
  sets: WorkoutSet[];
  planned: TemplateExercise[];
};

export type WorkoutSummary = {
  id: number;
  template_name: string | null;
  started_at: string;
  ended_at: string | null;
  set_count: number;
  exercise_names: string[];
  volume_kg: number;
};

export type SessionPoint = {
  workout_id: number;
  date: string; // YYYY-MM-DD
  best_weight_kg: number;
  best_reps: number;
  estimated_1rm_kg: number;
  volume_kg: number;
  sets: { weight_kg: number; reps: number; is_warmup: boolean }[];
};

export type ExerciseProgress = {
  exercise_id: number;
  name: string;
  muscle_group: MuscleGroup;
  sessions: SessionPoint[];
  records: {
    heaviest_weight_kg: number | null;
    best_estimated_1rm_kg: number | null;
    most_reps: number | null;
    best_session_volume_kg: number | null;
  };
};

export type LoggedExercise = {
  exercise_id: number;
  name: string;
  muscle_group: MuscleGroup;
  session_count: number;
  last_done: string;
};

export type WeekVolume = {
  week_start: string;
  muscle_group: MuscleGroup;
  sets: number;
  volume_kg: number;
};

export type MetricsDay = {
  date: string;
  weight_kg: number | null;
  sleep_hours: number | null;
  water_ml: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  hips_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  weight_kg_7d_avg?: number | null;
};

export type MetricsSummary = {
  today: string;
  latest_weight_kg: number | null;
  latest_weight_date: string | null;
  weight_7d_avg: number | null;
  weight_7d_change: number | null;
  sleep_7d_avg: number | null;
  water_7d_avg: number | null;
  days_logged_7d: number;
};

export type CoachReason = "start" | "add_weight" | "add_reps" | "build_up" | "deload";

export type CoachPlanItem = {
  exercise_id: number;
  exercise: string;
  weight_kg: number | null;
  reps: number;
  sets: number;
  note: string;
};

export type CoachReport = {
  summary: string;
  wins: string[];
  concerns: string[];
  next_week_plan: CoachPlanItem[];
  source: "ai" | "rules";
  disclaimer: string;
};

export type SavedCoachReport = {
  id: number;
  week_start: string;
  created_at: string;
  source: "ai" | "rules";
  model: string | null;
  tokens_used: number;
  cached: boolean;
  report: CoachReport;
};

export type NextExercise = {
  exercise_id: number;
  exercise: string;
  weight_kg: number | null;
  reps: number;
  sets: number;
  rep_low: number;
  rep_high: number;
  reason: CoachReason;
  explanation: string;
};

export type NextWorkout = {
  based_on: string;
  template_id: number | null;
  exercises: NextExercise[];
};

export type RecentRecord = {
  exercise_id: number;
  name: string;
  workout_id: number;
  date: string;
  weight_kg: number;
  reps: number;
  estimated_1rm_kg: number;
  previous_best_kg: number;
};
