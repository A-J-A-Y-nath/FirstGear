import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {ArrowRight, Search} from 'lucide-react';
import type {NavItem} from '../../types/navigation';
import {Modal} from './Modal';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  navItems: NavItem[];
}

export function GlobalSearchModal({isOpen, onClose, navItems}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(term) ||
        item.description?.toLowerCase().includes(term) ||
        item.section.toLowerCase().includes(term),
    );
  }, [navItems, query]);

  const handleSelect = (path: string) => {
    navigate(path);
    setQuery('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Search workspace"
      description="Jump to pages and modules available to your role."
      size="md"
    >
      <div className="space-y-4">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#7E668F]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a page or module name..."
            className="h-10 w-full rounded-lg border border-[#D8C7E5] bg-white pl-9 pr-3.5 text-sm text-[#2A1438] placeholder:text-[#9683A4] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
          />
        </div>
        <div className="divide-y divide-[#EFE7F5] rounded-lg border border-[#E8DDF0] overflow-hidden">
          {matches.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#6E5780]">
              No accessible pages matched “{query}”.
            </p>
          ) : (
            matches.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.path)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F6ECFA] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6ECFA] text-[#6E3481]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#2A1438] truncate">{item.label}</p>
                      <p className="text-xs text-[#7E668F] truncate">
                        {item.section}
                        {item.isPlaceholder ? ' · Planned module' : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#A569BD]" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
