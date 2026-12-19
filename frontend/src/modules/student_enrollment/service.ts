import {apiClient} from '../../services/apiClient';
import type {ApiResponse, PaginatedData} from '../../types/api';
import type {
  Course,
  CoursePayload,
  DocumentStatus,
  DocumentTypeConfig,
  EnquiryDetail,
  EnquirySource,
  EnquiryStats,
  EnquiryStatus,
  EnquirySummary,
  Enrollment,
  EnrollmentStatus,
  FollowUpChannel,
  InitialPaymentMethod,
  LearnerDetail,
  LearnerDocument,
  LearnerSummary,
  LicenceStatus,
  StaffOption,
  TrialOutcome,
  TrialVehicleCategory,
  VehicleCategory,
} from './types';

export const studentEnrollmentService = {
  // Lookups
  async getStaffOptions(role?: 'admin_owner' | 'office_staff' | 'instructor'): Promise<StaffOption[]> {
    const res = await apiClient.get<ApiResponse<StaffOption[]>>(
      '/student-enrollment/staff-options',
      {params: role ? {role} : undefined},
    );
    return res.data.data;
  },

  // Courses
  async listCourses(params: {
    page?: number;
    page_size?: number;
    include_inactive?: boolean;
    vehicle_category?: VehicleCategory | '';
    search?: string;
  } = {}): Promise<PaginatedData<Course>> {
    const query: Record<string, string | number | boolean> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    };
    if (params.include_inactive) query.include_inactive = true;
    if (params.vehicle_category) query.vehicle_category = params.vehicle_category;
    if (params.search?.trim()) query.search = params.search.trim();
    const res = await apiClient.get<ApiResponse<PaginatedData<Course>>>('/courses', {params: query});
    return res.data.data;
  },

  async createCourse(payload: CoursePayload): Promise<Course> {
    const res = await apiClient.post<ApiResponse<Course>>('/courses', payload);
    return res.data.data;
  },

  async updateCourse(id: string, payload: Partial<CoursePayload>): Promise<Course> {
    const res = await apiClient.patch<ApiResponse<Course>>(`/courses/${id}`, payload);
    return res.data.data;
  },

  async toggleCourseActive(id: string): Promise<Course> {
    const res = await apiClient.post<ApiResponse<Course>>(`/courses/${id}/toggle-active`);
    return res.data.data;
  },

  // Enquiries & CRM
  async getEnquirySummary(): Promise<EnquiryStats> {
    const res = await apiClient.get<ApiResponse<EnquiryStats>>('/enquiries/summary');
    return res.data.data;
  },

  async listEnquiries(params: {
    page?: number;
    page_size?: number;
    search?: string;
    status?: EnquiryStatus | '';
    source?: EnquirySource | '';
    interested_vehicle?: VehicleCategory | '';
    assigned_staff_id?: string;
    overdue_only?: boolean;
  } = {}): Promise<PaginatedData<EnquirySummary>> {
    const query: Record<string, string | number | boolean> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 10,
    };
    if (params.search?.trim()) query.search = params.search.trim();
    if (params.status) query.status = params.status;
    if (params.source) query.source = params.source;
    if (params.interested_vehicle) query.interested_vehicle = params.interested_vehicle;
    if (params.assigned_staff_id) query.assigned_staff_id = params.assigned_staff_id;
    if (params.overdue_only) query.overdue_only = true;
    const res = await apiClient.get<ApiResponse<PaginatedData<EnquirySummary>>>('/enquiries', {
      params: query,
    });
    return res.data.data;
  },

  async getEnquiry(id: string): Promise<EnquiryDetail> {
    const res = await apiClient.get<ApiResponse<EnquiryDetail>>(`/enquiries/${id}`);
    return res.data.data;
  },

  async createEnquiry(payload: {
    full_name: string;
    phone: string;
    email?: string | null;
    source: EnquirySource;
    interested_vehicle: VehicleCategory;
    interested_course_id?: string | null;
    learners_licence_status: LicenceStatus;
    pickup_required: boolean;
    pickup_location?: string | null;
    notes?: string | null;
    assigned_staff_id?: string | null;
    next_follow_up_at?: string | null;
  }): Promise<EnquiryDetail> {
    const res = await apiClient.post<ApiResponse<EnquiryDetail>>('/enquiries', payload);
    return res.data.data;
  },

  async updateEnquiry(id: string, payload: Record<string, unknown>): Promise<EnquiryDetail> {
    const res = await apiClient.patch<ApiResponse<EnquiryDetail>>(`/enquiries/${id}`, payload);
    return res.data.data;
  },

  async addFollowUp(
    enquiryId: string,
    payload: {
      channel: FollowUpChannel;
      summary: string;
      outcome?: string | null;
      next_follow_up_at?: string | null;
      status_update?: EnquiryStatus | null;
    },
  ): Promise<EnquiryDetail> {
    const res = await apiClient.post<ApiResponse<EnquiryDetail>>(
      `/enquiries/${enquiryId}/follow-ups`,
      payload,
    );
    return res.data.data;
  },

  async scheduleTrial(
    enquiryId: string,
    payload: {
      scheduled_date: string;
      scheduled_time: string;
      vehicle_category: TrialVehicleCategory;
      instructor_id?: string | null;
      pickup_required: boolean;
      pickup_location?: string | null;
      feedback?: string | null;
    },
  ): Promise<EnquiryDetail> {
    const res = await apiClient.post<ApiResponse<EnquiryDetail>>(
      `/enquiries/${enquiryId}/trials`,
      payload,
    );
    return res.data.data;
  },

  async updateTrial(
    enquiryId: string,
    trialId: string,
    payload: {outcome?: TrialOutcome; feedback?: string | null},
  ): Promise<EnquiryDetail> {
    const res = await apiClient.patch<ApiResponse<EnquiryDetail>>(
      `/enquiries/${enquiryId}/trials/${trialId}`,
      payload,
    );
    return res.data.data;
  },

  async convertEnquiry(
    enquiryId: string,
    payload: {
      course_id?: string | null;
      date_of_birth?: string | null;
      gender?: string | null;
      address?: string | null;
      city?: string | null;
      emergency_contact_name?: string | null;
      emergency_contact_phone?: string | null;
      emergency_contact_relation?: string | null;
      preferred_start_date?: string | null;
      assigned_instructor_id?: string | null;
      woman_instructor_preferred: boolean;
      pickup_required?: boolean;
      pickup_location?: string | null;
      create_enrollment: boolean;
      govt_fee_estimate_inr: number;
      discount_inr: number;
      initial_payment_amount_inr: number;
      initial_payment_method: InitialPaymentMethod;
      initial_payment_reference?: string | null;
      create_account: boolean;
      account_password?: string | null;
      notes?: string | null;
    },
  ): Promise<{enquiry: EnquirySummary; learner: LearnerDetail; enrollment: Enrollment | null; reused_existing_learner: boolean}> {
    const res = await apiClient.post(`/enquiries/${enquiryId}/convert`, payload);
    return res.data.data;
  },

  // Learners
  async listLearners(params: {
    page?: number;
    page_size?: number;
    search?: string;
    vehicle_preference?: VehicleCategory | '';
  } = {}): Promise<PaginatedData<LearnerSummary>> {
    const query: Record<string, string | number> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 10,
    };
    if (params.search?.trim()) query.search = params.search.trim();
    if (params.vehicle_preference) query.vehicle_preference = params.vehicle_preference;
    const res = await apiClient.get<ApiResponse<PaginatedData<LearnerSummary>>>('/learners', {
      params: query,
    });
    return res.data.data;
  },

  async getLearner(id: string): Promise<LearnerDetail> {
    const res = await apiClient.get<ApiResponse<LearnerDetail>>(`/learners/${id}`);
    return res.data.data;
  },

  async getMyLearnerProfile(): Promise<LearnerDetail | null> {
    const res = await apiClient.get<ApiResponse<LearnerDetail | null>>('/learners/me');
    return res.data.data;
  },

  async updateMyLearnerProfile(payload: Record<string, unknown>): Promise<LearnerDetail> {
    const res = await apiClient.patch<ApiResponse<LearnerDetail>>('/learners/me', payload);
    return res.data.data;
  },

  async createLearner(payload: Record<string, unknown>): Promise<LearnerDetail> {
    const res = await apiClient.post<ApiResponse<LearnerDetail>>('/learners', payload);
    return res.data.data;
  },

  async updateLearner(id: string, payload: Record<string, unknown>): Promise<LearnerDetail> {
    const res = await apiClient.patch<ApiResponse<LearnerDetail>>(`/learners/${id}`, payload);
    return res.data.data;
  },

  // Enrollments
  async listEnrollments(params: {
    page?: number;
    page_size?: number;
    learner_id?: string;
    course_id?: string;
    status?: EnrollmentStatus | '';
    search?: string;
  } = {}): Promise<PaginatedData<Enrollment>> {
    const query: Record<string, string | number> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 10,
    };
    if (params.learner_id) query.learner_id = params.learner_id;
    if (params.course_id) query.course_id = params.course_id;
    if (params.status) query.status = params.status;
    if (params.search?.trim()) query.search = params.search.trim();
    const res = await apiClient.get<ApiResponse<PaginatedData<Enrollment>>>('/enrollments', {
      params: query,
    });
    return res.data.data;
  },

  async createEnrollment(payload: {
    learner_id: string;
    course_id: string;
    start_date?: string | null;
    expected_end_date?: string | null;
    assigned_instructor_id?: string | null;
    govt_fee_estimate_inr: number;
    discount_inr: number;
    initial_payment_amount_inr: number;
    initial_payment_method: InitialPaymentMethod;
    initial_payment_reference?: string | null;
    notes?: string | null;
  }): Promise<Enrollment> {
    const res = await apiClient.post<ApiResponse<Enrollment>>('/enrollments', payload);
    return res.data.data;
  },

  async updateEnrollment(id: string, payload: Record<string, unknown>): Promise<Enrollment> {
    const res = await apiClient.patch<ApiResponse<Enrollment>>(`/enrollments/${id}`, payload);
    return res.data.data;
  },

  // Documents
  async listDocumentTypes(includeInactive = false): Promise<DocumentTypeConfig[]> {
    const res = await apiClient.get<ApiResponse<DocumentTypeConfig[]>>('/document-types', {
      params: includeInactive ? {include_inactive: true} : undefined,
    });
    return res.data.data;
  },

  async createDocumentType(payload: {
    code: string;
    label: string;
    description?: string | null;
    is_required: boolean;
    max_size_mb: number;
  }): Promise<DocumentTypeConfig> {
    const res = await apiClient.post<ApiResponse<DocumentTypeConfig>>('/document-types', payload);
    return res.data.data;
  },

  async updateDocumentType(id: string, payload: Partial<DocumentTypeConfig>): Promise<DocumentTypeConfig> {
    const res = await apiClient.patch<ApiResponse<DocumentTypeConfig>>(
      `/document-types/${id}`,
      payload,
    );
    return res.data.data;
  },

  async listAllDocuments(params: {
    page?: number;
    page_size?: number;
    status?: DocumentStatus | '';
    document_type_id?: string;
    search?: string;
  } = {}): Promise<PaginatedData<LearnerDocument>> {
    const query: Record<string, string | number> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 10,
    };
    if (params.status) query.status = params.status;
    if (params.document_type_id) query.document_type_id = params.document_type_id;
    if (params.search?.trim()) query.search = params.search.trim();
    const res = await apiClient.get<ApiResponse<PaginatedData<LearnerDocument>>>('/documents', {
      params: query,
    });
    return res.data.data;
  },

  async listLearnerDocuments(learnerId: string): Promise<LearnerDocument[]> {
    const res = await apiClient.get<ApiResponse<LearnerDocument[]>>(
      `/learners/${learnerId}/documents`,
    );
    return res.data.data;
  },

  async uploadLearnerDocument(
    learnerId: string,
    payload: {
      document_type_id: string;
      file: File;
      document_number?: string;
      expires_at?: string;
    },
  ): Promise<LearnerDocument> {
    const formData = new FormData();
    formData.append('document_type_id', payload.document_type_id);
    formData.append('file', payload.file);
    if (payload.document_number?.trim()) {
      formData.append('document_number', payload.document_number.trim());
    }
    if (payload.expires_at) {
      formData.append('expires_at', payload.expires_at);
    }
    const res = await apiClient.post<ApiResponse<LearnerDocument>>(
      `/learners/${learnerId}/documents`,
      formData,
      {headers: {'Content-Type': 'multipart/form-data'}},
    );
    return res.data.data;
  },

  async updateDocumentStatus(
    documentId: string,
    payload: {status: DocumentStatus; rejection_reason?: string | null},
  ): Promise<LearnerDocument> {
    const res = await apiClient.patch<ApiResponse<LearnerDocument>>(
      `/documents/${documentId}/status`,
      payload,
    );
    return res.data.data;
  },

  async downloadDocument(documentId: string, filename: string): Promise<void> {
    const res = await apiClient.get(`/documents/${documentId}/download`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data as Blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
