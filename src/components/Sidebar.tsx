const TABS = [
  { id: 'watchlist', label: 'Watchlist', active: true },
  { id: 'movers', label: 'Biggest movers', active: false },
  { id: 'compare', label: 'Compare', active: false },
  { id: 'alerts', label: 'Alerts', active: false },
];

export function Sidebar() {
  return (
    <aside className="sidebar">
      <div>
        <div className="wordmark">
          What's<br />Ticking<span className="wordmark-dot">.</span>
        </div>
        <div className="wordmark-tag">Read the market in plain English</div>

        <nav className="sidebar-nav">
          {TABS.map((tab) => (
            <div
              key={tab.id}
              className={tab.active ? 'nav-item nav-item-active' : 'nav-item nav-item-soon'}
            >
              {tab.active && <span className="nav-dot" />}
              {tab.label}
              {!tab.active && <span className="nav-soon">soon</span>}
            </div>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer">
        Informational only.<br />Not investment advice.
      </div>
    </aside>
  );
}