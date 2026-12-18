import { GroupList } from "@/components/chat/group-list";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-full max-w-7xl border-x">
      <GroupList />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
