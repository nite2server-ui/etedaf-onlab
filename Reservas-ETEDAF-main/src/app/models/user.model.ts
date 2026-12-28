export type UserRole = 'admin' | 'teacher';

export interface UserSummary {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  approved: number;
  isOwner?: boolean;
  active?: boolean;
  isAnonymized?: boolean;
}

export interface PublicTeacher {
  id: number;
  name: string;
}
