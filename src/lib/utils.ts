import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatKg(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(safe)} kg`;
}

export function formatDateIN(isoDate: string | undefined | null, withTime = false): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const datePart = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
  if (!withTime) return datePart;
  const timePart = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return `${datePart}, ${timePart}`;
}

export function toInputDate(isoDate?: string): string {
  if (!isoDate) return new Date().toISOString().slice(0, 10);
  return isoDate.slice(0, 10);
}

export function daysBetween(fromIso: string, toIso = new Date().toISOString()): number {
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getFreshnessInfo(expiryIso: string): {
  label: string;
  daysLeft: number;
  tone: 'fresh' | 'aging' | 'urgent' | 'expired';
} {
  const daysLeft = daysBetween(new Date().toISOString(), expiryIso);
  if (daysLeft < 0) return { label: `Expired (${Math.abs(daysLeft)}d ago)`, daysLeft, tone: 'expired' };
  if (daysLeft <= 1) return { label: daysLeft === 0 ? 'Expires today' : '1d left', daysLeft, tone: 'urgent' };
  if (daysLeft <= 3) return { label: `${daysLeft}d left`, daysLeft, tone: 'aging' };
  return { label: `${daysLeft}d left`, daysLeft, tone: 'fresh' };
}
