'use client';

// Shown when the product list could not be loaded at all (server/database
// error), as opposed to "No products found" when filters match nothing.
export default function ProductsLoadError({ onRetry }) {
    return (
        <div className="empty-state" role="alert">
            <div className="empty-state-icon">{'⚠️'}</div>
            <h3>Couldn&apos;t load products</h3>
            <p>The catalogue is temporarily unavailable. Please try again in a few minutes.</p>
            {onRetry && (
                <button className="btn btn-secondary btn-sm" onClick={onRetry} type="button">
                    Try again
                </button>
            )}
        </div>
    );
}
