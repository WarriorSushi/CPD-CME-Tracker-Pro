// Core types for CME Tracker

export interface User {
  id: number;
  profession: string;
  creditSystem: CreditSystem;
  annualRequirement: number;
  requirementPeriod: number; // Period in years (1, 2, 3, 5, etc.)
  cycleStartDate?: string; // When their current requirement cycle started
  cycleEndDate?: string; // When their current requirement cycle ends
  // Profile information
  profileName?: string; // User's display name
  age?: number; // User's age
  profilePicturePath?: string; // Path to profile picture
  createdAt: string;
}

export interface CMEEntry {
  id: number;
  title: string;
  provider: string;
  dateAttended: string;
  creditsEarned: number;
  category: string;
  notes?: string;
  certificatePath?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Certificate {
  id: number;
  filePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  thumbnailPath?: string;
  cmeEntryId?: number;
  createdAt: string;
}

export interface LicenseRenewal {
  id: number;
  licenseType: string;
  issuingAuthority: string;
  licenseNumber?: string;
  expirationDate: string;
  renewalDate?: string;
  requiredCredits: number;
  completedCredits: number;
  status: LicenseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CMEEventReminder {
  id: number;
  eventName: string;
  eventDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSetting {
  id: number;
  key: string;
  value: string;
  updatedAt: string;
}

// Enums
export type CreditSystem = 'CME' | 'CPD' | 'CE' | 'Hours' | 'Points';
export type LicenseStatus = 'active' | 'expired' | 'pending_renewal' | 'suspended';
export type NotificationInterval = 90 | 60 | 30 | 14 | 7 | 1;

// Profession types
export type Profession = 
  | 'Physician'
  | 'Nurse'
  | 'Pharmacist'
  | 'Allied Health'
  | 'Other';

// Navigation types moved to navigation.ts to avoid conflicts

// Form types
export interface CMEEntryForm {
  title: string;
  provider: string;
  dateAttended: Date;
  creditsEarned: string;
  category: string;
  notes: string;
}

export interface OnboardingData {
  profession: Profession;
  country: string;
  creditSystem: CreditSystem;
  annualRequirement: number;
  licenses: LicenseRenewal[];
}

// Database operation types
export interface DatabaseOperationResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

// File types
export interface FileInfo {
  uri: string;
  name: string;
  type: string;
  size: number;
}

// Progress tracking
export interface Progress {
  totalRequired: number;
  totalCompleted: number;
  percentage: number;
  remainingDays: number;
  status: 'on_track' | 'behind' | 'completed' | 'overdue';
}

// Notification types
export interface NotificationPayload {
  id: string;
  title: string;
  body: string;
  data?: {
    licenseId?: number;
    entryId?: number;
    type: 'license_renewal' | 'cme_deadline' | 'general';
  };
}

// Animation types
export interface AnimationConfig {
  duration: number;
  easing?: 'ease-in' | 'ease-out' | 'ease-in-out';
  delay?: number;
}

// Theme related types (extending the theme.ts types)
import { StyleProp, ViewStyle, TextStyle } from 'react-native';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'destructive' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  enableSound?: boolean;
  soundVolume?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

// Tracking cycle types (multi-cycle feature)
export interface TrackingCycle {
  id: number;
  name: string;
  requiredCredits: number;
  startDate: string;      // ISO date
  endDate: string;        // ISO date
  categoryFilter?: string[]; // null = all categories
  color: string;          // hex color
  notes?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CycleProgress {
  cycle: TrackingCycle;
  completedCredits: number;
  percentage: number;
  daysRemaining: number;
  status: 'on_track' | 'behind' | 'completed' | 'overdue';
}

// Export utility types
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

// Export navigation types
export * from './navigation';