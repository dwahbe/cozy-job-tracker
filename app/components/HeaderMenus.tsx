'use client';

// Loaded on demand by SiteHeader, so pages don't pay for the menu code until a menu is used.
import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import type { Session } from 'next-auth';
import { signOut } from 'next-auth/react';
import { HistoryIcon, LogOutIcon, MessageCircleIcon, SettingsIcon } from 'lucide-react';
import { FeedbackDialog } from './FeedbackButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

interface MenuProps {
  /** The button's classes and contents, shared with the stand-in shown before this loads. */
  className: string;
  children: React.ReactNode;
}

/** Mounts open: it's first rendered by the click that asks for it. */
export function AboutMenu({ className, children }: MenuProps) {
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeFeedback = useCallback(() => {
    setFeedbackOpen(false);
    triggerRef.current?.focus();
  }, []);

  return (
    <>
      <DropdownMenu modal={false} defaultOpen>
        <DropdownMenuTrigger ref={triggerRef} className={className}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          onCloseAutoFocus={(event) => {
            // The feedback form has just taken focus; don't pull it back to the menu button.
            if (document.querySelector('[data-feedback-modal]')) event.preventDefault();
          }}
        >
          <DropdownMenuItem asChild>
            <Link href="/changelog">
              <HistoryIcon />
              Changelog
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setFeedbackOpen(true)}>
            <MessageCircleIcon />
            Send feedback
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FeedbackDialog isOpen={feedbackOpen} onClose={closeFeedback} />
    </>
  );
}

/** Mounts open, like AboutMenu. */
export function UserMenu({ className, children, user }: MenuProps & { user: Session['user'] }) {
  return (
    <DropdownMenu modal={false} defaultOpen>
      <DropdownMenuTrigger className={className}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        {user?.email && (
          <>
            <div className="px-2.5 py-1.5">
              <p className="truncate text-sm font-medium">{user.name || 'No name set'}</p>
              <p className="muted truncate text-xs">{user.email}</p>
            </div>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <SettingsIcon />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => signOut({ callbackUrl: '/' })}>
          <LogOutIcon />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
