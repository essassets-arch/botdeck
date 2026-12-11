export type UserRole = 'OWNER' | 'ADMIN' | 'AGENT';

export type SubscriptionState = 'ACTIVE' | 'TRIAL_PENDING' | 'EXPIRED';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isSuperAdmin: boolean;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  planCode: string;
  planName: string;
  planExpiresAt: string | null;
  subscriptionState: SubscriptionState;
  daysRemaining: number | null;
  aiAgentEnabled: boolean;
  apiAccessEnabled: boolean;
  isSuspended: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}

export interface InlineButtonDef {
  text: string;
  type: 'URL' | 'CALLBACK';
  value: string;
}

export interface FlowStepDef {
  text: string;
  mediaUrl?: string;
  mediaType?: 'NONE' | 'PHOTO' | 'DOCUMENT';
  buttons?: InlineButtonDef[][];
}

export interface PublicSaasPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  priceInr: number;
  interval: string;
  maxBots: number;
  maxSubscribers: number;
  maxVipPlans: number;
  maxTeamMembers: number;
  maxBroadcastsPerMonth: number;
  aiAgentEnabled: boolean;
  businessModeEnabled: boolean;
  apiAccessEnabled: boolean;
  platformFeePercent: number;
  features: string[];
}

export interface BroadcastPayload {
  text: string;
  mediaUrl?: string | null;
  mediaType?: 'NONE' | 'PHOTO' | 'DOCUMENT';
  buttons?: InlineButtonDef[][];
  campaignId?: string;
}

export interface InboxSocketMessageEvent {
  conversationId: string;
  organizationId: string;
  message: {
    id: string;
    direction: 'INBOUND' | 'OUTBOUND';
    senderType: string;
    text: string | null;
    mediaUrl: string | null;
    mediaType: string;
    createdAt: string;
  };
  conversation?: {
    id: string;
    unreadCount: number;
    lastMessagePreview: string | null;
    lastMessageAt: string;
    aiPaused: boolean;
    channelType: 'BOT_DM' | 'BUSINESS_DM';
  };
}
