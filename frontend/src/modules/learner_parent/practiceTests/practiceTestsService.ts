import {apiClient} from '../../../services/apiClient';
import type {ApiResponse, PaginatedData} from '../../../types/api';
import type {
  AnswerSubmissionItem,
  AttemptDetail,
  AttemptStartPayload,
  AttemptStatus,
  AttemptSummary,
  LearnerReadiness,
  PracticeQuestion,
  PracticeTestTemplate,
  QuestionCategory,
  QuestionCreatePayload,
  QuestionDifficulty,
  QuestionUpdatePayload,
  TemplateCreatePayload,
  TemplateUpdatePayload,
} from './types';

const BASE = '/learner-parent/practice-tests';

export interface QuestionListParams {
  page?: number;
  page_size?: number;
  category?: QuestionCategory | '';
  difficulty?: QuestionDifficulty | '';
  is_active?: boolean | '';
  search?: string;
}

export const practiceTestsService = {
  async listQuestions(params: QuestionListParams = {}): Promise<PaginatedData<PracticeQuestion>> {
    const query: Record<string, string | number | boolean> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    };
    if (params.category) query.category = params.category;
    if (params.difficulty) query.difficulty = params.difficulty;
    if (params.is_active !== '' && params.is_active !== undefined) {
      query.is_active = params.is_active;
    }
    if (params.search?.trim()) query.search = params.search.trim();

    const {data} = await apiClient.get<ApiResponse<PaginatedData<PracticeQuestion>>>(
      `${BASE}/questions`,
      {params: query},
    );
    return data.data;
  },

  async createQuestion(payload: QuestionCreatePayload): Promise<PracticeQuestion> {
    const {data} = await apiClient.post<ApiResponse<PracticeQuestion>>(
      `${BASE}/questions`,
      payload,
    );
    return data.data;
  },

  async updateQuestion(id: string, payload: QuestionUpdatePayload): Promise<PracticeQuestion> {
    const {data} = await apiClient.patch<ApiResponse<PracticeQuestion>>(
      `${BASE}/questions/${id}`,
      payload,
    );
    return data.data;
  },

  async archiveQuestion(id: string): Promise<PracticeQuestion> {
    const {data} = await apiClient.delete<ApiResponse<PracticeQuestion>>(
      `${BASE}/questions/${id}`,
    );
    return data.data;
  },

  async listTemplates(params: {
    page?: number;
    page_size?: number;
    include_inactive?: boolean;
    category?: QuestionCategory | '';
  } = {}): Promise<PaginatedData<PracticeTestTemplate>> {
    const query: Record<string, string | number | boolean> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    };
    if (params.include_inactive) query.include_inactive = true;
    if (params.category) query.category = params.category;

    const {data} = await apiClient.get<ApiResponse<PaginatedData<PracticeTestTemplate>>>(
      `${BASE}/templates`,
      {params: query},
    );
    return data.data;
  },

  async createTemplate(payload: TemplateCreatePayload): Promise<PracticeTestTemplate> {
    const {data} = await apiClient.post<ApiResponse<PracticeTestTemplate>>(
      `${BASE}/templates`,
      payload,
    );
    return data.data;
  },

  async updateTemplate(id: string, payload: TemplateUpdatePayload): Promise<PracticeTestTemplate> {
    const {data} = await apiClient.patch<ApiResponse<PracticeTestTemplate>>(
      `${BASE}/templates/${id}`,
      payload,
    );
    return data.data;
  },

  async startAttempt(payload: AttemptStartPayload): Promise<AttemptDetail> {
    const {data} = await apiClient.post<ApiResponse<AttemptDetail>>(`${BASE}/attempts`, payload);
    return data.data;
  },

  async listAttempts(params: {
    page?: number;
    page_size?: number;
    status?: AttemptStatus | '';
  } = {}): Promise<PaginatedData<AttemptSummary>> {
    const query: Record<string, string | number> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    };
    if (params.status) query.status = params.status;

    const {data} = await apiClient.get<ApiResponse<PaginatedData<AttemptSummary>>>(
      `${BASE}/attempts`,
      {params: query},
    );
    return data.data;
  },

  async getAttempt(id: string, incorrectOnly = false): Promise<AttemptDetail> {
    const {data} = await apiClient.get<ApiResponse<AttemptDetail>>(`${BASE}/attempts/${id}`, {
      params: incorrectOnly ? {incorrect_only: true} : undefined,
    });
    return data.data;
  },

  async submitAttempt(id: string, answers: AnswerSubmissionItem[]): Promise<AttemptDetail> {
    const {data} = await apiClient.post<ApiResponse<AttemptDetail>>(
      `${BASE}/attempts/${id}/submit`,
      {answers},
    );
    return data.data;
  },

  async getReadiness(): Promise<LearnerReadiness> {
    const {data} = await apiClient.get<ApiResponse<LearnerReadiness>>(`${BASE}/readiness`);
    return data.data;
  },
};