import {apiClient} from '../../services/apiClient';
import type {ApiResponse, PaginatedData} from '../../types/api';
import type {
  BreakdownProposal,
  BreakdownReport,
  BreakdownSeverity,
  FuelLog,
  InstructorLeave,
  InstructorProfile,
  InstructorShift,
  LearnerAvailabilityBundle,
  LearnerOption,
  LearnerPreferences,
  LessonBooking,
  LessonStatus,
  LessonType,
  MaintenanceRecord,
  OverrideType,
  SchedulingSuggestion,
  TimeWindow,
  Vehicle,
  VehicleReminder,
  VehicleStatus,
} from './types';

export const schedulingFleetService = {
  // Lookups
  async listLearners(): Promise<LearnerOption[]> {
    const res = await apiClient.get<ApiResponse<PaginatedData<LearnerOption>>>('/learners?page_size=100');
    return res.data.data.items;
  },

  // Learner Availability & Preferences
  async getMyAvailability(): Promise<LearnerAvailabilityBundle> {
    const res = await apiClient.get<ApiResponse<LearnerAvailabilityBundle>>(
      '/scheduling/learners/me/availability',
    );
    return res.data.data;
  },

  async updateMyAvailability(payload: {
    preferences: LearnerPreferences;
    weekly_rules: TimeWindow[];
  }): Promise<{data: LearnerAvailabilityBundle; message?: string | null}> {
    const res = await apiClient.put<ApiResponse<LearnerAvailabilityBundle>>(
      '/scheduling/learners/me/availability',
      payload,
    );
    return {data: res.data.data, message: res.data.message};
  },

  async getLearnerAvailability(learnerId: string): Promise<LearnerAvailabilityBundle> {
    const res = await apiClient.get<ApiResponse<LearnerAvailabilityBundle>>(
      `/scheduling/learners/${learnerId}/availability`,
    );
    return res.data.data;
  },

  async updateLearnerAvailability(
    learnerId: string,
    payload: {preferences: LearnerPreferences; weekly_rules: TimeWindow[]},
  ): Promise<{data: LearnerAvailabilityBundle; message?: string | null}> {
    const res = await apiClient.put<ApiResponse<LearnerAvailabilityBundle>>(
      `/scheduling/learners/${learnerId}/availability`,
      payload,
    );
    return {data: res.data.data, message: res.data.message};
  },

  async addOverride(
    learnerId: string,
    payload: {
      override_date: string;
      override_type: OverrideType;
      start_time?: string | null;
      end_time?: string | null;
      reason?: string;
    },
  ): Promise<{data: LearnerAvailabilityBundle; message?: string | null}> {
    const res = await apiClient.post<ApiResponse<LearnerAvailabilityBundle>>(
      `/scheduling/learners/${learnerId}/availability/overrides`,
      payload,
    );
    return {data: res.data.data, message: res.data.message};
  },

  async deleteOverride(learnerId: string, overrideId: string): Promise<void> {
    await apiClient.delete(`/scheduling/learners/${learnerId}/availability/overrides/${overrideId}`);
  },

  // Instructors
  async listInstructors(category?: string): Promise<InstructorProfile[]> {
    const res = await apiClient.get<ApiResponse<InstructorProfile[]>>('/scheduling/instructors', {
      params: category ? {category} : undefined,
    });
    return res.data.data;
  },

  async createInstructor(payload: Partial<InstructorProfile> & {full_name: string; phone: string; qualified_categories: string[]}): Promise<InstructorProfile> {
    const res = await apiClient.post<ApiResponse<InstructorProfile>>('/scheduling/instructors', payload);
    return res.data.data;
  },

  async updateInstructor(id: string, payload: Partial<InstructorProfile>): Promise<InstructorProfile> {
    const res = await apiClient.patch<ApiResponse<InstructorProfile>>(`/scheduling/instructors/${id}`, payload);
    return res.data.data;
  },

  async replaceInstructorShifts(id: string, shifts: InstructorShift[]): Promise<InstructorProfile> {
    const res = await apiClient.put<ApiResponse<InstructorProfile>>(
      `/scheduling/instructors/${id}/shifts`,
      shifts,
    );
    return res.data.data;
  },

  async addInstructorLeave(
    id: string,
    payload: {
      leave_type: string;
      start_date: string;
      end_date: string;
      start_time?: string | null;
      end_time?: string | null;
      reason?: string;
    },
  ): Promise<InstructorLeave> {
    const res = await apiClient.post<ApiResponse<InstructorLeave>>(
      `/scheduling/instructors/${id}/leaves`,
      payload,
    );
    return res.data.data;
  },

  // Vehicles
  async listVehicles(params?: {category?: string; status?: VehicleStatus}): Promise<Vehicle[]> {
    const res = await apiClient.get<ApiResponse<Vehicle[]>>('/scheduling/vehicles', {params});
    return res.data.data;
  },

  async createVehicle(payload: Partial<Vehicle> & {registration_number: string; model: string}): Promise<Vehicle> {
    const res = await apiClient.post<ApiResponse<Vehicle>>('/scheduling/vehicles', payload);
    return res.data.data;
  },

  async updateVehicle(id: string, payload: Partial<Vehicle>): Promise<Vehicle> {
    const res = await apiClient.patch<ApiResponse<Vehicle>>(`/scheduling/vehicles/${id}`, payload);
    return res.data.data;
  },

  async getVehicleReminders(daysAhead = 45): Promise<VehicleReminder[]> {
    const res = await apiClient.get<ApiResponse<VehicleReminder[]>>('/scheduling/vehicles/reminders', {
      params: {days_ahead: daysAhead},
    });
    return res.data.data;
  },

  async listMaintenance(vehicleId: string): Promise<MaintenanceRecord[]> {
    const res = await apiClient.get<ApiResponse<MaintenanceRecord[]>>(
      `/scheduling/vehicles/${vehicleId}/maintenance`,
    );
    return res.data.data;
  },

  async addMaintenance(
    vehicleId: string,
    payload: {
      record_type: string;
      title: string;
      service_date: string;
      cost_inr: number;
      vendor_name?: string;
      description?: string;
      next_service_due_date?: string | null;
      status?: string;
      mark_vehicle_under_maintenance?: boolean;
    },
  ): Promise<MaintenanceRecord> {
    const res = await apiClient.post<ApiResponse<MaintenanceRecord>>(
      `/scheduling/vehicles/${vehicleId}/maintenance`,
      payload,
    );
    return res.data.data;
  },

  async listFuelLogs(vehicleId: string): Promise<FuelLog[]> {
    const res = await apiClient.get<ApiResponse<FuelLog[]>>(
      `/scheduling/vehicles/${vehicleId}/fuel-logs`,
    );
    return res.data.data;
  },

  async addFuelLog(
    vehicleId: string,
    payload: {fuel_date: string; liters: number; cost_inr: number; odometer_km?: number; fuel_station?: string},
  ): Promise<FuelLog> {
    const res = await apiClient.post<ApiResponse<FuelLog>>(
      `/scheduling/vehicles/${vehicleId}/fuel-logs`,
      payload,
    );
    return res.data.data;
  },

  async listBreakdowns(vehicleId?: string): Promise<BreakdownReport[]> {
    const res = await apiClient.get<ApiResponse<BreakdownReport[]>>('/scheduling/breakdowns', {
      params: vehicleId ? {vehicle_id: vehicleId} : undefined,
    });
    return res.data.data;
  },

  async reportBreakdown(
    vehicleId: string,
    payload: {severity: BreakdownSeverity; description: string; location?: string},
  ): Promise<BreakdownReport> {
    const res = await apiClient.post<ApiResponse<BreakdownReport>>(
      `/scheduling/vehicles/${vehicleId}/breakdowns`,
      payload,
    );
    return res.data.data;
  },

  async approveReassignment(proposalId: string, replacementVehicleId?: string): Promise<BreakdownProposal> {
    const res = await apiClient.post<ApiResponse<BreakdownProposal>>(
      `/scheduling/breakdowns/proposals/${proposalId}/approve`,
      null,
      {params: replacementVehicleId ? {replacement_vehicle_id: replacementVehicleId} : undefined},
    );
    return res.data.data;
  },

  async resolveBreakdown(reportId: string, restoreVehicleStatus: VehicleStatus = 'available'): Promise<BreakdownReport> {
    const res = await apiClient.post<ApiResponse<BreakdownReport>>(
      `/scheduling/breakdowns/${reportId}/resolve`,
      {restore_vehicle_status: restoreVehicleStatus},
    );
    return res.data.data;
  },

  // Bookings & Suggestions
  async listBookings(params?: {
    date_from?: string;
    date_to?: string;
    learner_id?: string;
    instructor_id?: string;
    vehicle_id?: string;
    lesson_type?: LessonType;
    status?: LessonStatus;
  }): Promise<LessonBooking[]> {
    const res = await apiClient.get<ApiResponse<LessonBooking[]>>('/scheduling/bookings', {params});
    return res.data.data;
  },

  async validateBooking(payload: {
    learner_id: string;
    instructor_id: string;
    vehicle_id?: string | null;
    lesson_type: LessonType;
    scheduled_date: string;
    start_time: string;
    duration_minutes: number;
    pickup_required: boolean;
    pickup_location?: string | null;
  }): Promise<{is_valid: boolean; violations: string[]; available_credits: number}> {
    const res = await apiClient.post<
      ApiResponse<{is_valid: boolean; violations: string[]; available_credits: number}>
    >('/scheduling/bookings/validate', payload);
    return res.data.data;
  },

  async createBooking(payload: {
    learner_id: string;
    instructor_id: string;
    vehicle_id?: string | null;
    lesson_type: LessonType;
    scheduled_date: string;
    start_time: string;
    duration_minutes: number;
    pickup_required: boolean;
    pickup_location?: string | null;
    notes?: string;
  }): Promise<LessonBooking> {
    const res = await apiClient.post<ApiResponse<LessonBooking>>('/scheduling/bookings', payload);
    return res.data.data;
  },

  async cancelBooking(bookingId: string, reason: string, schoolInitiated: boolean): Promise<LessonBooking> {
    const res = await apiClient.post<ApiResponse<LessonBooking>>(
      `/scheduling/bookings/${bookingId}/cancel`,
      {reason, school_initiated: schoolInitiated},
    );
    return res.data.data;
  },

  async rescheduleBooking(
    bookingId: string,
    payload: {
      new_date: string;
      new_start_time: string;
      new_duration_minutes?: number;
      new_instructor_id?: string;
      new_vehicle_id?: string | null;
      reason?: string;
    },
  ): Promise<LessonBooking> {
    const res = await apiClient.post<ApiResponse<LessonBooking>>(
      `/scheduling/bookings/${bookingId}/reschedule`,
      payload,
    );
    return res.data.data;
  },

  async requestChange(payload: {
    booking_id: string;
    request_type: 'reschedule' | 'cancel';
    reason: string;
    preferred_date?: string;
    preferred_start_time?: string;
  }): Promise<void> {
    await apiClient.post('/scheduling/change-requests', payload);
  },

  async getSuggestions(payload: {
    learner_id: string;
    lesson_type: LessonType;
    start_date: string;
    end_date: string;
    duration_minutes: number;
    max_suggestions?: number;
  }): Promise<SchedulingSuggestion[]> {
    const res = await apiClient.post<ApiResponse<SchedulingSuggestion[]>>(
      '/scheduling/suggestions',
      payload,
    );
    return res.data.data;
  },
};
