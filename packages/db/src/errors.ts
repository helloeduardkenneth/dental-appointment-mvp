import { Prisma } from "@prisma/client";

export function isPrismaUniqueViolation(
  err: unknown,
  targetField?: string
): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  if (err.code !== "P2002") {
    return false;
  }
  if (!targetField) {
    return true;
  }
  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.some((item) => String(item).includes(targetField));
  }
  if (typeof target === "string") {
    return target.includes(targetField);
  }
  return false;
}

export function isPgExclusionViolation(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const metaCode = (err.meta as { code?: string } | undefined)?.code;
    if (metaCode === "23P01") {
      return true;
    }
    if (err.message.includes("23P01") || err.message.includes("appointments_no_dentist_overlap_excl")) {
      return true;
    }
  }
  if (err instanceof Error) {
    return (
      err.message.includes("23P01") ||
      err.message.includes("appointments_no_dentist_overlap_excl")
    );
  }
  return false;
}
