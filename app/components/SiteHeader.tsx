'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ChevronDownIcon } from 'lucide-react';
import { MobileMenu } from './MobileMenu';
import { showToast } from './Toast';

const CHROME_EXT_URL =
  'https://chromewebstore.google.com/detail/cozy-job-tracker/jnkjaboanaihkoiidmpjolldkgkbpllm';

const MENU_BUTTON =
  'group flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-foreground/5';

// The menus are fetched when someone reaches for one, not with every page.
const loadMenus = () => import('./HeaderMenus');
// Only a head start: if it fails, the click tries again and says so.
const preloadMenus = () => {
  loadMenus().catch(() => {});
};

/** Stands in for a menu's button until the menu is first used. */
function MenuButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={false}
      onPointerEnter={preloadMenus}
      onFocus={preloadMenus}
      onClick={onClick}
      className={MENU_BUTTON}
    >
      {children}
    </button>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isLoggedIn = !!session?.user;

  const [menus, setMenus] = useState<Awaited<ReturnType<typeof loadMenus>> | null>(null);
  const [aboutUsed, setAboutUsed] = useState(false);
  const [userUsed, setUserUsed] = useState(false);

  // Not lazy(): a failed download (offline, or a new version is out) would take the page down.
  const openMenu = async (markUsed: (used: boolean) => void) => {
    try {
      setMenus(await loadMenus());
      markUsed(true);
    } catch {
      showToast("I couldn't open that menu — reload the page and try again.");
    }
  };

  const displayName = session?.user?.name || session?.user?.email || 'Account';
  const aboutLabel = (
    <>
      About
      <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
    </>
  );
  const userLabel = (
    <>
      <span className="max-w-[120px] truncate sm:max-w-[180px]">{displayName}</span>
      <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
    </>
  );
  const isAppPage = /^\/(board|network|settings)(\/|$)/.test(pathname);

  return (
    <header className={`topbar${isAppPage ? '' : ' topbar-sticky'}`}>
      <nav className="topbar-pill">
        <div className="flex items-center gap-6">
          <Link href="/" className="brand">
            cozy job tracker
          </Link>
          {isLoggedIn && (
            <nav className="flex items-center gap-1">
              <Link
                href="/board"
                className={`text-sm px-3 py-1.5 rounded-md transition-colors ${
                  pathname.startsWith('/board')
                    ? 'font-semibold bg-foreground/10'
                    : 'muted hover:bg-foreground/5'
                }`}
              >
                Job board
              </Link>
              <Link
                href="/network"
                className={`text-sm px-3 py-1.5 rounded-md transition-colors ${
                  pathname.startsWith('/network')
                    ? 'font-semibold bg-foreground/10'
                    : 'muted hover:bg-foreground/5'
                }`}
              >
                Network
              </Link>
            </nav>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-3">
          <a
            href={CHROME_EXT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="topbar-whats-new flex items-center gap-1.5 no-underline"
          >
            <svg className="w-4 h-4" viewBox="0 0 48 48">
              <defs>
                <linearGradient
                  id="chrome-a"
                  x1="3.2173"
                  y1="15"
                  x2="44.7812"
                  y2="15"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stopColor="#d93025" />
                  <stop offset="1" stopColor="#ea4335" />
                </linearGradient>
                <linearGradient
                  id="chrome-b"
                  x1="20.7219"
                  y1="47.6791"
                  x2="41.5039"
                  y2="11.6837"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stopColor="#fcc934" />
                  <stop offset="1" stopColor="#fbbc04" />
                </linearGradient>
                <linearGradient
                  id="chrome-c"
                  x1="26.5981"
                  y1="46.5015"
                  x2="5.8161"
                  y2="10.506"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stopColor="#1e8e3e" />
                  <stop offset="1" stopColor="#34a853" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="23.9947" r="12" fill="#fff" />
              <path
                d="M24,12H44.7812a23.9939,23.9939,0,0,0-41.5639.0029L13.6079,30l.0093-.0024A11.9852,11.9852,0,0,1,24,12Z"
                fill="url(#chrome-a)"
              />
              <circle cx="24" cy="24" r="9.5" fill="#1a73e8" />
              <path
                d="M34.3913,30.0029,24.0007,48A23.994,23.994,0,0,0,44.78,12.0031H23.9989l-.0025.0093A11.985,11.985,0,0,1,34.3913,30.0029Z"
                fill="url(#chrome-b)"
              />
              <path
                d="M13.6086,30.0031,3.218,12.006A23.994,23.994,0,0,0,24.0025,48L34.3931,30.0029l-.0067-.0068a11.9852,11.9852,0,0,1-20.7778.007Z"
                fill="url(#chrome-c)"
              />
            </svg>
            Chrome extension
          </a>

          {menus && aboutUsed ? (
            <menus.AboutMenu className={MENU_BUTTON}>{aboutLabel}</menus.AboutMenu>
          ) : (
            <MenuButton onClick={() => openMenu(setAboutUsed)}>{aboutLabel}</MenuButton>
          )}

          {/* Fixed-width slot so the control doesn't pop in (and shift the header) once the session loads. */}
          <div className="flex min-w-[4.5rem] justify-end">
            {status === 'loading' ? (
              <span className="h-8 w-[4.5rem] rounded-md bg-foreground/5" aria-hidden="true" />
            ) : isLoggedIn ? (
              menus && userUsed ? (
                <menus.UserMenu className={MENU_BUTTON} user={session.user}>
                  {userLabel}
                </menus.UserMenu>
              ) : (
                <MenuButton onClick={() => openMenu(setUserUsed)}>{userLabel}</MenuButton>
              )
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm">
                Sign in
              </Link>
            )}
          </div>
        </div>

        <MobileMenu />
      </nav>
    </header>
  );
}
