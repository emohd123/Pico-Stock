'use client';

import { useCallback, useEffect, useState } from 'react';

export function useProducts(category) {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    // Set when the products could not be loaded (server error, network failure,
    // bad response) so pages can tell "nothing matches" apart from "load failed".
    const [error, setError] = useState(null);
    const [attempt, setAttempt] = useState(0);

    const retry = useCallback(() => setAttempt((n) => n + 1), []);

    useEffect(() => {
        let cancelled = false;

        async function loadProducts() {
            setLoading(true);
            setError(null);

            try {
                const query = category ? `?category=${encodeURIComponent(category)}` : '';
                const response = await fetch(`/api/products${query}`);
                const data = await response.json().catch(() => null);

                if (!response.ok || !Array.isArray(data)) {
                    throw new Error(data?.error || `Request failed (${response.status})`);
                }

                if (!cancelled) {
                    setProducts(data);
                }
            } catch (err) {
                if (!cancelled) {
                    setProducts([]);
                    setError(err?.message || 'Failed to load products');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadProducts();

        return () => {
            cancelled = true;
        };
    }, [category, attempt]);

    return { products, loading, error, retry };
}
