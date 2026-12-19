import {Bell, CheckCheck} from 'lucide-react';
import {useState} from 'react';
import {DropdownMenu} from './DropdownMenu';
import {EmptyState} from './EmptyState';

export interface NotificationItem {
  id: string;
  title: string;
  summary: string;
  timestamp: string;
  read: boolean;
}

const INITIAL_DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'demo-1',
    title: 'Foundation initialized',
    summary: 'Role-based navigation and authentication endpoints are ready for module teams.',
    timestamp: 'Today · Demo item',
    read: false,
  },
  {
    id: 'demo-2',
    title: 'Notification channel placeholder',
    summary: 'Connect your module event feed here once backend notifications are implemented.',
    timestamp: 'Demo item',
    read: true,
  },
];

export function NotificationPanel() {
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_DEMO_NOTIFICATIONS);
  const unreadCount = items.filter((i) => !i.read).length;

  const markAllRead = () => {
    setItems((prev) => prev.map((item) => ({...item, read: true})));
  };

  const clearAll = () => setItems([]);

  return (
    <DropdownMenu
      align="right"
      panelClassName="w-[330px] p-0 overflow-hidden"
      trigger={
        <button
          type="button"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#48235C] hover:bg-[#F6ECFA] hover:border-[#E8DDF0] transition-colors cursor-pointer"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[#6E3481]" />
          )}
        </button>
      }
    >
      {() => (
        <div>
          <div className="flex items-center justify-between border-b border-[#EFE7F5] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#2A1438]">Notifications</p>
              <p className="text-[11px] text-[#7E668F]">Demonstration preview feed</p>
            </div>
            {items.length > 0 && (
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E3481] hover:text-[#48235C] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-[11px] font-medium text-[#7E668F] hover:text-[#48235C] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <div className="max-h-[300px] overflow-y-auto divide-y divide-[#EFE7F5]">
            {items.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="You're all caught up"
                  description="Live notifications from lessons, enquiries, and payments will appear here once module integrations are built."
                  className="py-6 border-0 bg-transparent"
                />
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={item.read ? 'px-4 py-3 bg-white' : 'px-4 py-3 bg-[#FAF7FC]'}
                >
                  <p className="text-xs font-semibold text-[#2A1438]">{item.title}</p>
                  <p className="mt-0.5 text-xs text-[#5F4770] leading-relaxed">{item.summary}</p>
                  <p className="mt-1 text-[11px] text-[#8E7AA0]">{item.timestamp}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </DropdownMenu>
  );
}
