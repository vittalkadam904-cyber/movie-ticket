import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppRoute = 'home' | 'book' | 'ticket' | 'scanner' | 'admin';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; route: AppRoute; path: string }[] = [
    { label: 'Home', route: 'home', path: '/' },
    { label: 'Book', route: 'book', path: '/book' },
    { label: 'Scanner', route: 'scanner', path: '/scanner' },
    { label: 'Admin', route: 'admin', path: '/admin' },
  ];

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F7F5F0]/95 backdrop-blur-xs border-b border-[#DFD9CE] print:hidden">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="font-display text-2xl font-medium tracking-tight text-[#141311] whitespace-nowrap shrink-0"
        >
          Mini Cinema
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-8 text-sm text-[#63605A]" aria-label="Main navigation">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                e.preventDefault();
                handleLink(item.path);
              }}
              data-active={currentRoute === item.route}
              className={`nav-link whitespace-nowrap shrink-0 transition-colors ${
                currentRoute === item.route
                  ? 'text-[#141311] font-medium'
                  : 'hover:text-[#141311]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('/book')}
            className="hidden sm:inline-flex items-center px-5 py-2.5 bg-[#141311] text-[#F7F5F0] text-xs font-medium tracking-wide hover:bg-[#2B2925] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book Your Ticket
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 text-[#141311] cursor-pointer"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#DFD9CE] bg-[#F7F5F0] px-5 py-4 flex flex-col gap-3">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                e.preventDefault();
                handleLink(item.path);
              }}
              className={`py-2 text-sm border-b border-[#DFD9CE]/60 ${
                currentRoute === item.route ? 'text-[#141311] font-medium' : 'text-[#63605A]'
              }`}
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => handleLink('/book')}
            className="mt-1 w-full px-5 py-3 bg-[#141311] text-[#F7F5F0] text-xs font-medium tracking-wide cursor-pointer"
          >
            Book Your Ticket
          </button>
        </div>
      )}
    </header>
  );
}
