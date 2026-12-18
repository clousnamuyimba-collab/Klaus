import type { ChatMessageView } from "@/server/services/chat";

export type Msg = ChatMessageView;
export type Member = { userId: string; role: "OWNER" | "ADMIN" | "MEMBER"; name: string; imageUrl: string | null };
export type GroupInfo = {
  id: string;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  inviteCode: string | null;
  onlyAdminsCanPost: boolean;
  members: Member[];
};
