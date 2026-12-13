import { useQuery } from '@tanstack/react-query'
import { fetchWrappedSummary } from '../services/wrapped.js'

export default function useWrapped(filters = {}, { enabled = true } = {}) {
  const query = useQuery({
    queryKey: ['wrapped', filters],
    queryFn: ({ signal }) => fetchWrappedSummary(filters, { signal }),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  })

  return {
    data: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
