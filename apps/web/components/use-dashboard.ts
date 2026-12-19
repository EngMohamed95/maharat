"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, stateFromError, type LoadState } from "../lib/api";

type Money = { currency: string; amountMinor: number };
type SummaryUser = { id: string; displayName: string; email: string; roles: string[] };

export type StudentSummary = {
  role: "STUDENT";
  user: SummaryUser;
  stats: {
    upcomingLessons: number;
    nextLesson: { id:string; startsAt: string; tutorName: string } | null;
    completedLessons: number;
    learningMinutes: number;
    distinctTutors: number;
    spent: Money[];
  };
};

export type TutorSummary = {
  role: "TUTOR";
  user: SummaryUser;
  stats: {
    todayLessons: number;
    todayMinutes: number;
    upcomingLessons: number;
    activeStudents: number;
    averageRating: number | null;
    reviewCount: number;
    monthEarnings: Money[];
    profileStatus: string | null;
    profileCompleteness: number;
    profileChecklist: { key: string; done: boolean }[];
  };
};

export type AdminSummary = {
  role: "ADMIN";
  user: SummaryUser;
  stats: {
    totalUsers: number;
    newUsersThisWeek: number;
    activeTutors: number;
    pendingApplications: number;
    bookingsToday: number;
    completionRate: number | null;
    grossVolume: (Money & { platformFeeMinor: number })[];
  };
};

type Summary = StudentSummary | TutorSummary | AdminSummary;
type ByRole = { STUDENT: StudentSummary; TUTOR: TutorSummary; ADMIN: AdminSummary };

/** Loads /dashboard/summary and narrows it to the dashboard's expected role. */
export function useDashboard<R extends keyof ByRole>(expected: R) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [state, setState] = useState<LoadState | "wrong-role">("loading");

  const reload = useCallback(() => {
    apiGet<Summary>("/dashboard/summary?view="+expected)
      .then((data) => {
        setSummary(data);
        setState(data.role === expected ? "ready" : "wrong-role");
      })
      .catch((error) => {
        setSummary(null);
        setState(stateFromError(error));
      });
  }, [expected]);

  useEffect(reload, [reload]);

  return {
    state,
    data: state === "ready" ? (summary as ByRole[R]) : null,
    actualRole: summary?.role,
    reload,
  };
}
