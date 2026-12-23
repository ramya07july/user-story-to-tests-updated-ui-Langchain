import { useEffect, useState } from 'react'
import { getModelCatalog } from '../api'
import { ModelCatalogResponse } from '../types'

export function useModelCatalog() {
  const [catalog, setCatalog] = useState<ModelCatalogResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isCurrent = true
    getModelCatalog()
      .then(data => {
        if (isCurrent) setCatalog(data)
      })
      .catch(caught => {
        if (isCurrent) setError(caught instanceof Error ? caught.message : 'Could not load model catalog.')
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [])

  return { catalog, isLoading, error }
}
