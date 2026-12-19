export type QuestionCategory =
  | 'road_signs'
  | 'traffic_signals'
  | 'traffic_rules'
  | 'road_safety'
  | 'vehicle_knowledge';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export type AttemptStatus = 'in_progress' | 'submitted';

export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  road_signs: 'Road Signs',
  traffic_signals: 'Traffic Signals',
  traffic_rules: 'Traffic Rules',
  road_safety: 'Road Safety',
  vehicle_knowledge: 'Vehicle Knowledge',
};

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const READINESS_LABELS: Record<string, string> = {
  not_started: 'Not Started',
  needs_practice: 'Needs Practice',
  developing: 'Developing',
  ready_for_mock: 'Ready for Mock',
  strong_readiness: 'Strong Readiness',
};

export const CATEGORY_OPTIONS: Array<{label: string; value: QuestionCategory}> = [
  {value: 'road_signs', label: 'Road Signs'},
  {value: 'traffic_signals', label: 'Traffic Signals'},
  {value: 'traffic_rules', label: 'Traffic Rules'},
  {value: 'road_safety', label: 'Road Safety'},
  {value: 'vehicle_knowledge', label: 'Vehicle Knowledge'},
];

export const DIFFICULTY_OPTIONS: Array<{label: string; value: QuestionDifficulty}> = [
  {value: 'easy', label: 'Easy'},
  {value: 'medium', label: 'Medium'},
  {value: 'hard', label: 'Hard'},
];

export interface QuestionOptionInput {
  option_label: string;
  option_text: string;
  is_correct: boolean;
}

export interface QuestionOptionRead {
  id: string;
  option_label: string;
  option_text: string;
  is_correct: boolean;
  display_order: number;
}

export interface QuestionOptionPublic {
  option_label: string;
  option_text: string;
}

export interface PracticeQuestion {
  id: string;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  question_text: string;
  image_url: string | null;
  explanation: string;
  is_active: boolean;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  options: QuestionOptionRead[];
}

export interface QuestionCreatePayload {
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  question_text: string;
  image_url: string | null;
  explanation: string;
  options: QuestionOptionInput[];
}

export interface QuestionUpdatePayload {
  category?: QuestionCategory;
  difficulty?: QuestionDifficulty;
  question_text?: string;
  image_url?: string | null;
  explanation?: string;
  is_active?: boolean;
  options?: QuestionOptionInput[];
}

export interface PracticeTestTemplate {
  id: string;
  title: string;
  description: string | null;
  category: QuestionCategory | null;
  difficulty: QuestionDifficulty | null;
  question_count: number;
  pass_percentage: string;
  time_limit_minutes: number | null;
  is_active: boolean;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
}

export interface TemplateCreatePayload {
  title: string;
  description: string | null;
  category: QuestionCategory | null;
  difficulty: QuestionDifficulty | null;
  question_count: number;
  pass_percentage: string;
  time_limit_minutes: number | null;
}

export interface TemplateUpdatePayload {
  is_active?: boolean;
  title?: string;
  description?: string | null;
  category?: QuestionCategory | null;
  difficulty?: QuestionDifficulty | null;
  question_count?: number;
  pass_percentage?: string;
  time_limit_minutes?: number | null;
}

export interface AttemptStartPayload {
  template_id?: string | null;
  title?: string | null;
  category?: QuestionCategory | null;
  difficulty?: QuestionDifficulty | null;
  question_count?: number;
  pass_percentage?: string;
  time_limit_minutes?: number | null;
}

export interface AnswerSubmissionItem {
  question_order: number;
  selected_option_label: string | null;
}

export interface AttemptAnswerItem {
  question_order: number;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  question_text: string;
  image_url: string | null;
  options: QuestionOptionPublic[];
  selected_option_label: string | null;
  selected_option_text: string | null;
  is_correct: boolean | null;
  correct_option_label: string | null;
  correct_option_text: string | null;
  explanation: string | null;
}

export interface AttemptSummary {
  id: string;
  user_id: string;
  template_id: string | null;
  title_snapshot: string;
  category_filter: QuestionCategory | null;
  difficulty_filter: QuestionDifficulty | null;
  status: AttemptStatus;
  total_questions: number;
  pass_percentage_snapshot: string;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  score_percentage: string | null;
  passed_internal_check: boolean | null;
  was_timed_out: boolean;
  time_limit_minutes: number | null;
  started_at: string;
  expires_at: string | null;
  submitted_at: string | null;
}

export interface AttemptDetail extends AttemptSummary {
  answers: AttemptAnswerItem[];
  readiness_disclaimer: string;
}

export interface CategoryPerformance {
  category: QuestionCategory;
  total_answered: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  accuracy_percentage: string;
  is_weak_area: boolean;
}

export interface LearnerReadiness {
  user_id: string;
  total_submitted_attempts: number;
  passed_attempts: number;
  failed_attempts: number;
  average_score_percentage: string | null;
  best_score_percentage: string | null;
  readiness_level: string;
  weak_categories: QuestionCategory[];
  category_breakdown: CategoryPerformance[];
  readiness_disclaimer: string;
}