import React, { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import PWAInstallPrompt from './PWAInstallPrompt'
import {
  HomeIcon,
  QrCodeIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  Bars3Icon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  CubeIcon,
  Squares2X2Icon,
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  BuildingOfficeIcon,
  WrenchScrewdriverIcon,
  WrenchIcon,
  UserGroupIcon,
  PrinterIcon,
  PuzzlePieceIcon,
  BoltIcon,
  RectangleStackIcon
} from '@heroicons/react/24/outline'

interface LayoutProps {
  children: ReactNode
}

interface BaseNavigationItem {
  name: string
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
}

interface NavigationItemWithHref extends BaseNavigationItem {
  href: string
  submenu?: never
}

interface NavigationItemWithSubmenu extends BaseNavigationItem {
  href?: never
  submenu: Array<{
    name: string
    href: string
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  }>
}

type NavigationItem = NavigationItemWithHref | NavigationItemWithSubmenu

// Station Panel Navigation
const stationNavigation: NavigationItem[] = [
  { name: 'EL/Assembly', href: '/station-1', icon: ClipboardDocumentListIcon },
  { name: 'Framing', href: '/station-2', icon: PuzzlePieceIcon },
  { name: 'Jbox', href: '/station-3', icon: WrenchIcon },
  { name: 'Simulation/Testing', href: '/station-4', icon: BoltIcon },
  { name: 'Pallet Management/Pack Out', href: '/pallet-manager', icon: RectangleStackIcon },
  { name: 'Rework Station', href: '/rework-station', icon: WrenchScrewdriverIcon },
  { name: 'Scan Panel', href: '/scan', icon: QrCodeIcon },
]

// Admin Panel Navigation
const adminNavigation: NavigationItem[] = [
  { name: 'Dashboard', href: '/admin/dashboard', icon: HomeIcon },
  { name: 'Manufacturing Orders', href: '/admin/manufacturing-orders', icon: ClipboardDocumentCheckIcon },
  { name: 'Customer Management', href: '/admin/customers', icon: BuildingOfficeIcon },
  { name: 'User Management', href: '/admin/users', icon: UserGroupIcon },
  { name: 'Pallet Management', href: '/admin/pallet-management', icon: Squares2X2Icon },
  { name: 'Label Printing', href: '/admin/label-printing', icon: PrinterIcon },
  { name: 'Inspections', href: '/admin/inspections', icon: ClipboardDocumentCheckIcon },
  { name: 'Barcode Audit Log', href: '/admin/barcode-audit', icon: QrCodeIcon },
  { name: 'Rework Dashboard', href: '/admin/rework', icon: WrenchScrewdriverIcon },
  { name: 'Decided Non-Spec Panels', href: '/admin/finalized-panels', icon: XMarkIcon },
  
  { 
    name: 'Settings', 
    icon: Cog6ToothIcon,
    submenu: [
      { name: 'General Settings', href: '/admin/settings', icon: Cog6ToothIcon },
      { name: 'Manual Sync', href: '/admin/manual-sync', icon: ShieldCheckIcon },
    ]
  },
]

export default function Layout({ children }: LayoutProps) {
  const location = useLocation()
  const { isAuthenticated, isLoading, logout, user } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false)
  const [stationsSubmenuOpen, setStationsSubmenuOpen] = useState(false)
  const [settingsSubmenuOpen, setSettingsSubmenuOpen] = useState(false)

  // Determine which navigation to show based on the current path AND user role
  const isAdminPanel = location.pathname.startsWith('/admin')
  const hasAdminRole = user?.role === 'PRODUCTION_SUPERVISOR' || user?.role === 'QC_MANAGER' || user?.role === 'SYSTEM_ADMIN'
  
  // Filter station navigation based on user's station assignments
  const filteredStationNavigation = React.useMemo(() => {
    if (!user) return [];
    
    // Admin roles see all navigation
    if (hasAdminRole) return stationNavigation;
    
    // Filter for station inspectors based on assignments
    if (user.role === 'STATION_INSPECTOR') {
      const assignments = Array.isArray(user.station_assignments) 
        ? user.station_assignments 
        : [];
      
      return stationNavigation.filter(item => {
        // Only filter items with href (regular navigation items)
        if (!('href' in item) || !item.href) return false;
        
        // Always show Rework Station and Scan Panel
        if (item.href === '/rework-station' || item.href === '/scan') {
          return true;
        }
        
        // Show Pallet Manager if user has station assignment 99 (Pallet Management)
        if (item.href === '/pallet-manager') {
          return assignments.includes(99);
        }
        
        // Filter stations based on assignments
        if (item.href.startsWith('/station-')) {
          const stationNumber = parseInt(item.href.replace('/station-', ''));
          return assignments.includes(stationNumber);
        }
        
        return true;
      });
    }
    
    return stationNavigation;
  }, [user, hasAdminRole]);
  
  // If on admin panel but user doesn't have admin role, they shouldn't see admin nav
  const navigation = (isAdminPanel && hasAdminRole) ? adminNavigation : filteredStationNavigation

  const handleLogout = async () => {
    try {
      await logout()
    } catch (error) {
      console.error('Logout error:', error)
    }
  }

  // Keyboard shortcut for toggling sidebar (Ctrl/Cmd + B)
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'b') {
        event.preventDefault()
        setDesktopSidebarCollapsed(!desktopSidebarCollapsed)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [desktopSidebarCollapsed])

  // Redirect to appropriate login if not authenticated
  if (!isLoading && !isAuthenticated && !['/login', '/admin/login', '/auth-status', '/unauthorized'].includes(location.pathname)) {
    // Redirect to admin login if trying to access admin panel
    if (isAdminPanel) {
      return <Navigate to="/admin/login" state={{ from: location }} replace />
    }
    // Redirect to station login for station panel
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // Redirect non-admin users away from admin panel
  if (isAuthenticated && isAdminPanel && !hasAdminRole && location.pathname !== '/unauthorized') {
    console.log('Layout: Non-admin user attempting to access admin panel, redirecting to unauthorized', {
      userRole: user?.role,
      path: location.pathname
    })
    return <Navigate to="/unauthorized" replace />
  }

  // When not authenticated (e.g., on the login page), hide navigation and header
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50">
        {children}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* PWA install prompt should not affect login LCP; show only after auth. */}
      <PWAInstallPrompt />
      {/* Header */}
      <header className={`bg-white shadow-sm border-b border-gray-200 transition-all duration-300 ${
        desktopSidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 gap-3">
            <div className="flex items-center min-w-0 flex-1">
              {/* Mobile menu button */}
              <button
                type="button"
                className="lg:hidden -m-2.5 inline-flex items-center justify-center rounded-md p-2.5 text-gray-700"
                onClick={() => setSidebarOpen(true)}
              >
                <span className="sr-only">Open sidebar</span>
                <Bars3Icon className="h-6 w-6" aria-hidden="true" />
              </button>
              
              <div className="flex items-center space-x-3 min-w-0">
                <img
                  src="/crossroads-solar-logo.webp"
                  alt="Crossroads Solar Logo"
                  className="h-8 w-8 flex-shrink-0 object-contain"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.includes('/crossroads-solar-logo-64.png')) {
                      img.src = '/crossroads-solar-logo-64.png';
                    }
                  }}
                />
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base md:text-lg lg:text-xl font-semibold text-gray-900 truncate">
                    Crossroads Solar Production Tracker
                  </h1>
                  <p className="text-xs text-gray-500 truncate hidden sm:block">
                    {isAdminPanel ? 'Admin Panel' : 'Station Panel'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-4 flex-shrink-0">
              <div className="hidden sm:block text-sm text-gray-500 max-w-[10rem] truncate">
                {user?.username}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main content for mobile/tablet (without sidebar) */}
      <main className="lg:hidden flex-1 scroll-container ios-scroll">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 mobile-content mobile-content-wrapper">
          {children}
          {/* Extra bottom spacing to ensure content is never hidden */}
          <div className="mobile-bottom-spacing"></div>
        </div>
      </main>

      {/* Bottom navigation for mobile/tablet */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 lg:hidden bottom-nav-height shadow-lg z-40">
        <div className="flex h-full overflow-x-auto scrollbar-hide">
          {navigation.map((item) => {
            if ('submenu' in item && item.submenu) {
              // Handle submenus (stations or settings)
              const isActive = item.submenu.some((subItem) => location.pathname === subItem.href)
              const isStations = item.name === 'Stations'
              const submenuOpen = isStations ? stationsSubmenuOpen : settingsSubmenuOpen
              const setSubmenuOpen = isStations ? setStationsSubmenuOpen : setSettingsSubmenuOpen
              
              return (
                <div key={item.name} className="relative flex-shrink-0 min-w-[80px]">
                  <button
                    onClick={() => setSubmenuOpen(!submenuOpen)}
                    className={`flex flex-col items-center justify-center py-2 px-2 w-full h-full ${
                      isActive
                        ? 'text-primary-600 bg-primary-50'
                        : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                    } transition-colors duration-200`}
                    title={item.name}
                  >
                    <item.icon className="h-5 w-5 mb-1" />
                    <span className="text-xs font-medium truncate">{item.name}</span>
                  </button>
                  
                  {/* Submenu dropdown */}
                  {submenuOpen && (
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-gray-200 rounded-lg shadow-lg">
                      {item.submenu.map((subItem) => {
                        const isSubActive = location.pathname === subItem.href
                        return (
                          <Link
                            key={subItem.name}
                            to={subItem.href}
                            onClick={() => setSubmenuOpen(false)}
                            className={`flex items-center px-3 py-2 text-sm ${
                              isSubActive
                                ? 'text-primary-600 bg-primary-50'
                                : 'text-gray-700 hover:text-primary-700 hover:bg-gray-50'
                            } first:rounded-t-lg last:rounded-b-lg`}
                          >
                            <subItem.icon className="h-4 w-4 mr-2" />
                            {subItem.name}
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            } else {
              // Handle regular navigation items
              const isActive = location.pathname === item.href
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`flex flex-col items-center justify-center py-2 px-2 flex-shrink-0 min-w-[80px] h-full ${
                    isActive
                      ? 'text-primary-600 bg-primary-50'
                      : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                  } transition-colors duration-200`}
                >
                  <item.icon className="h-5 w-5 mb-1" />
                  <span className="text-xs font-medium truncate">{item.name}</span>
                </Link>
              )
            }
          })}
          {/* More button to show additional navigation items */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-2 px-2 flex-shrink-0 min-w-[80px] h-full text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors duration-200"
            title="More options"
          >
            <Bars3Icon className="h-5 w-5 mb-1" />
            <span className="text-xs font-medium">More</span>
          </button>
          {/* Logout button */}
          <button
            onClick={handleLogout}
            className="flex flex-col items-center justify-center py-2 px-2 flex-shrink-0 min-w-[80px] h-full text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors duration-200"
            title="Logout"
          >
            <ArrowRightOnRectangleIcon className="h-5 w-5 mb-1" />
            <span className="text-xs font-medium">Logout</span>
          </button>
        </div>
      </nav>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="relative z-50 lg:hidden">
          <div className="fixed inset-0 bg-gray-900/80" onClick={() => setSidebarOpen(false)} />
          <div className="fixed inset-0 flex">
            <div className="relative mr-16 flex w-full max-w-xs flex-1">
              <div className="absolute left-full top-0 flex w-16 justify-center pt-5">
                <button
                  type="button"
                  className="-m-2.5 p-2.5"
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className="sr-only">Close sidebar</span>
                  <XMarkIcon className="h-6 w-6 text-white" aria-hidden="true" />
                </button>
              </div>
              <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-white px-6 pb-4">
                <div className="sidebar-header">
                  <div className="flex items-center space-x-3 mb-4">
                    <img
                      src="/crossroads-solar-logo.webp"
                      alt="Crossroads Solar Logo"
                      className="h-8 w-8 object-contain"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.src.includes('/crossroads-solar-logo-64.png')) {
                          img.src = '/crossroads-solar-logo-64.png';
                        }
                      }}
                    />
                    <h2 className="text-lg font-semibold text-gray-900">Crossroads Solar</h2>
                  </div>
                  <h2 className="text-lg font-semibold text-gray-900">Navigation</h2>
                  <button
                    type="button"
                    className="lg:hidden sidebar-internal-toggle"
                    onClick={() => setSidebarOpen(false)}
                    title="Close sidebar"
                  >
                    <span className="sr-only">Close sidebar</span>
                    <XMarkIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex flex-1 flex-col">
                  <ul role="list" className="flex flex-1 flex-col gap-y-7">
                    <li>
                      <ul role="list" className="-mx-2 space-y-1">
                        {navigation.map((item) => {
                          if ('submenu' in item && item.submenu) {
                            // Handle submenus (stations or settings)
                            const isActive = item.submenu.some((subItem) => location.pathname === subItem.href)
                            const isStations = item.name === 'Stations'
                            const submenuOpen = isStations ? stationsSubmenuOpen : settingsSubmenuOpen
                            const setSubmenuOpen = isStations ? setStationsSubmenuOpen : setSettingsSubmenuOpen
                            
                            return (
                              <li key={item.name}>
                                <button
                                  onClick={() => setSubmenuOpen(!submenuOpen)}
                                  className={`group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold w-full text-left ${
                                    isActive
                                      ? 'bg-primary-100 text-primary-700'
                                      : 'text-gray-700 hover:text-primary-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <item.icon className="h-6 w-6 shrink-0" />
                                  {item.name}
                                  <ChevronDownIcon className={`h-4 w-4 ml-auto transition-transform ${submenuOpen ? 'rotate-180' : ''}`} />
                                </button>
                                
                                {/* Submenu items */}
                                {submenuOpen && (
                                  <ul className="ml-6 mt-1 space-y-1">
                                    {item.submenu.map((subItem) => {
                                      const isSubActive = location.pathname === subItem.href
                                      return (
                                        <li key={subItem.name}>
                                          <Link
                                            to={subItem.href}
                                            onClick={() => {
                                              setSidebarOpen(false)
                                              setSubmenuOpen(false)
                                            }}
                                            className={`group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-medium ${
                                              isSubActive
                                                ? 'bg-primary-50 text-primary-600'
                                                : 'text-gray-600 hover:text-primary-700 hover:bg-gray-50'
                                            }`}
                                          >
                                            <subItem.icon className="h-5 w-5 shrink-0" />
                                            {subItem.name}
                                          </Link>
                                        </li>
                                      )
                                    })}
                                  </ul>
                                )}
                              </li>
                            )
                          } else {
                            // Handle regular navigation items
                            const isActive = location.pathname === item.href
                            return (
                              <li key={item.name}>
                                <Link
                                  to={item.href}
                                  onClick={() => setSidebarOpen(false)}
                                  className={`group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                                    isActive
                                      ? 'bg-primary-100 text-primary-700'
                                      : 'text-gray-700 hover:text-primary-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <item.icon className="h-6 w-6 shrink-0" />
                                  {item.name}
                                </Link>
                              </li>
                            )
                          }
                        })}
                        {/* Logout button in mobile sidebar */}
                        <li className="mt-4 pt-4 border-t border-gray-200">
                          <button
                            onClick={() => {
                              setSidebarOpen(false)
                              handleLogout()
                            }}
                            className="group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 w-full"
                          >
                            <ArrowRightOnRectangleIcon className="h-6 w-6 shrink-0" />
                            Logout
                          </button>
                        </li>
                      </ul>
                    </li>
                  </ul>
                </nav>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar for desktop */}
      <nav className={`hidden lg:block sidebar-desktop transition-all duration-300 ease-in-out ${
        desktopSidebarCollapsed ? 'w-16' : 'w-64'
      }`}>
        <div className="flex flex-col h-full">
          {/* Sidebar Header with Toggle Button */}
          <div className="sidebar-header">
            {!desktopSidebarCollapsed && (
              <h2 className="text-lg font-semibold text-gray-900">Navigation</h2>
            )}
            <button
              type="button"
              className="sidebar-internal-toggle"
              onClick={() => setDesktopSidebarCollapsed(!desktopSidebarCollapsed)}
              title={`${desktopSidebarCollapsed ? "Expand" : "Collapse"} sidebar`}
            >
              <span className="sr-only">
                {desktopSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              </span>
              {desktopSidebarCollapsed ? (
                <ChevronRightIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ChevronLeftIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          
          {/* Navigation Items */}
          <div className="flex-1 px-4 py-4 overflow-y-auto scrollbar-hide">
            <div className="space-y-2">
              {navigation.map((item) => {
                if ('submenu' in item && item.submenu) {
                  // Handle submenus (stations or settings)
                            const isActive = item.submenu.some((subItem) => location.pathname === subItem.href)
                            const isStations = item.name === 'Stations'
                            const submenuOpen = isStations ? stationsSubmenuOpen : settingsSubmenuOpen
                            const setSubmenuOpen = isStations ? setStationsSubmenuOpen : setSettingsSubmenuOpen
                  
                  return (
                    <div key={item.name} className="relative group">
                      <button
                        onClick={() => setSubmenuOpen(!submenuOpen)}
                        className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 w-full text-left ${
                          isActive
                            ? 'bg-primary-100 text-primary-700'
                            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                        }`}
                      >
                        <item.icon className="h-5 w-5 shrink-0" />
                        {!desktopSidebarCollapsed && (
                          <>
                            <span className="ml-3 transition-opacity duration-200">
                              {item.name}
                            </span>
                            <ChevronDownIcon className={`h-4 w-4 ml-auto transition-transform ${submenuOpen ? 'rotate-180' : ''}`} />
                          </>
                        )}
                      </button>
                      {desktopSidebarCollapsed && (
                        <div className="sidebar-item-tooltip">
                          {item.name}
                        </div>
                      )}
                      
                      {/* Submenu items */}
                      {submenuOpen && !desktopSidebarCollapsed && (
                        <div className="ml-6 mt-1 space-y-1">
                          {item.submenu.map((subItem) => {
                            const isSubActive = location.pathname === subItem.href
                            return (
                              <Link
                                key={subItem.name}
                                to={subItem.href}
                                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 ${
                                  isSubActive
                                    ? 'bg-primary-50 text-primary-600'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                                }`}
                              >
                                <subItem.icon className="h-4 w-4 shrink-0" />
                                <span className="ml-3">{subItem.name}</span>
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                } else {
                  // Handle regular navigation items
                  const isActive = location.pathname === item.href
                  return (
                    <div key={item.name} className="relative group">
                      <Link
                        to={item.href}
                        className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 ${
                          isActive
                            ? 'bg-primary-100 text-primary-700'
                            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                        }`}
                      >
                        <item.icon className="h-5 w-5 shrink-0" />
                        {!desktopSidebarCollapsed && (
                          <span className="ml-3 transition-opacity duration-200">
                            {item.name}
                          </span>
                        )}
                      </Link>
                      {desktopSidebarCollapsed && (
                        <div className="sidebar-item-tooltip">
                          {item.name}
                        </div>
                      )}
                    </div>
                  )
                }
              })}
            </div>
          </div>

          {/* Logout section at bottom of desktop sidebar */}
          <div className="px-4 py-4 border-t border-gray-200">
            <div className="relative group">
              <button
                onClick={handleLogout}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 w-full text-red-600 hover:text-red-700 hover:bg-red-50`}
              >
                <ArrowRightOnRectangleIcon className="h-5 w-5 shrink-0" />
                {!desktopSidebarCollapsed && (
                  <span className="ml-3 transition-opacity duration-200">
                    Logout
                  </span>
                )}
              </button>
              {desktopSidebarCollapsed && (
                <div className="sidebar-item-tooltip">
                  Logout
                </div>
              )}
            </div>
            {!desktopSidebarCollapsed && user && (
              <div className="mt-2 px-3 py-1 text-xs text-gray-500">
                Logged in as: {user.username}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main content wrapper for desktop sidebar */}
      <main className={`hidden lg:block content-with-sidebar scroll-container ios-scroll ${
        desktopSidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>
    </div>
  )
}
