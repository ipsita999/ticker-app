import { EXAMPLE_QUERIES } from '../lib/exampleQueries';

type SidebarProps = {
    onAsk: (question: string) => void;
};

export function Sidebar({ onAsk }: SidebarProps) {
    return (
        <aside className="sidebar">
            <div className="brand">
                <div className="wordmark">
                    What's{' '}<br />Ticking<span className="wordmark-dot">.</span>
                </div>
                <div className="wordmark-tag">Read the market in plain English</div>
            </div>

            <nav className="try" aria-label="Example questions">
                <h2 className="try-title">Try asking</h2>
                {EXAMPLE_QUERIES.map((question) => (
                    <button key={question} type="button" className="try-item" onClick={() => onAsk(question)}>
                        {question}
                    </button>
                ))}
            </nav>

            <p className="sidebar-footer">
                Informational only.<br />Not investment advice.
            </p>
        </aside>
    );
}