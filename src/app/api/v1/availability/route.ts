import { AvailabilityQuerySchema } from "@dental/contracts";
import {
  findActiveDentistById,
  findActiveServiceById,
  getAvailabilityScheduleContext,
} from "@dental/db";
import {
  SLOT_INTERVAL_MIN,
  generateDaySlots,
  getClinicDayBoundsUtc,
  workingWindowToUtc,
} from "@dental/domain";
import { requireAuth } from "@/lib/auth";
import {
  errorResponse,
  getClinicTimezone,
  handleRouteError,
  okResponse,
  zodErrorResponse,
} from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const parsed = AvailabilityQuerySchema.safeParse({
      dentistId: url.searchParams.get("dentistId") ?? undefined,
      serviceId: url.searchParams.get("serviceId") ?? undefined,
      date: url.searchParams.get("date") ?? undefined,
      excludeAppointmentId:
        url.searchParams.get("excludeAppointmentId") ?? undefined,
    });

    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const { dentistId, serviceId, date, excludeAppointmentId } = parsed.data;

    const [dentist, service] = await Promise.all([
      findActiveDentistById(dentistId),
      findActiveServiceById(serviceId),
    ]);

    if (!dentist) {
      return errorResponse("NOT_FOUND", "Dentist not found.", { status: 404 });
    }
    if (!service) {
      return errorResponse("NOT_FOUND", "Service not found.", { status: 404 });
    }

    const clinicTimezone = dentist.clinicTimezone || getClinicTimezone();

    let dayBounds;
    try {
      dayBounds = getClinicDayBoundsUtc(date, clinicTimezone);
    } catch {
      return errorResponse(
        "VALIDATION_ERROR",
        "Invalid calendar date. Expected YYYY-MM-DD.",
        { status: 400 }
      );
    }

    const scheduleResult = await getAvailabilityScheduleContext({
      dentistId,
      dayOfWeek: dayBounds.dayOfWeek,
      dayStartUtc: dayBounds.startUtc,
      dayEndUtc: dayBounds.endUtc,
      excludeAppointmentId,
      requestingUserId: auth.user.id,
      requestingRole: auth.user.role,
      requestingDentistProfileId: auth.user.dentistProfileId,
    });

    if (!scheduleResult.ok) {
      return errorResponse("NOT_FOUND", "Appointment not found.", {
        status: 404,
      });
    }

    const workingWindowsUtc = scheduleResult.context.workingHours.map((wh) =>
      workingWindowToUtc(date, wh.startMinute, wh.endMinute, clinicTimezone)
    );

    const slots = generateDaySlots({
      date,
      clinicTimezone,
      nowUtc: new Date(),
      workingWindowsUtc,
      serviceDurationMin: service.durationMin,
      bufferMin: service.bufferMin,
      slotIntervalMin: SLOT_INTERVAL_MIN,
      activeBookings: scheduleResult.context.activeBookings,
      timeBlocks: scheduleResult.context.timeBlocks,
    });

    return okResponse(
      {
        dentistId: dentist.id,
        serviceId: service.id,
        date,
        clinicTimezone,
        serviceDurationMin: service.durationMin,
        bufferMin: service.bufferMin,
        slotIntervalMin: SLOT_INTERVAL_MIN,
        slots,
      },
      200
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
