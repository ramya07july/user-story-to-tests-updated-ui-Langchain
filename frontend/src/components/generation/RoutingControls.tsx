import { ModelCatalogResponse } from '../../types'

interface RoutingControlsProps {
  catalog: ModelCatalogResponse | null
  isCatalogLoading: boolean
  routingMode: 'auto' | 'specific'
  complexityOverride: '' | 'low' | 'medium' | 'high'
  preferredProvider: 'groq' | 'openai' | 'anthropic' | ''
  preferredModel: string
  allowFallback: boolean
  onRoutingModeChange: (value: 'auto' | 'specific') => void
  onComplexityChange: (value: '' | 'low' | 'medium' | 'high') => void
  onProviderChange: (value: 'groq' | 'openai' | 'anthropic') => void
  onModelChange: (value: string) => void
  onFallbackChange: (value: boolean) => void
}

export function RoutingControls(props: RoutingControlsProps) {
  const enabledProviders = props.catalog?.models.filter(model => model.enabled) || []

  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
      <legend className="form-label">Model routing</legend>

      <div className="form-group">
        <label htmlFor="routingMode" className="form-label">Routing mode</label>
        <select
          id="routingMode"
          className="form-input"
          value={props.routingMode}
          onChange={(event) => props.onRoutingModeChange(event.target.value as 'auto' | 'specific')}
          disabled={!props.catalog || props.isCatalogLoading}
        >
          <option value="auto">Automatic (recommended)</option>
          {props.catalog?.allowSpecificSelection && <option value="specific">Specific model</option>}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="complexityOverride" className="form-label">Complexity override</label>
        <select
          id="complexityOverride"
          className="form-input"
          value={props.complexityOverride}
          onChange={(event) => props.onComplexityChange(event.target.value as '' | 'low' | 'medium' | 'high')}
        >
          <option value="">Automatic</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </div>

      {props.routingMode === 'specific' && (
        <>
          <div className="form-group">
            <label htmlFor="preferredProvider" className="form-label">Provider</label>
            <select
              id="preferredProvider"
              className="form-input"
              value={props.preferredProvider}
              onChange={(event) => props.onProviderChange(event.target.value as 'groq' | 'openai' | 'anthropic')}
            >
              {enabledProviders.map(model => (
                <option key={model.provider} value={model.provider}>{model.provider}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="preferredModel" className="form-label">Model</label>
            <select
              id="preferredModel"
              className="form-input"
              value={props.preferredModel}
              onChange={(event) => props.onModelChange(event.target.value)}
            >
              {props.catalog?.models
                .filter(model => model.enabled && model.provider === props.preferredProvider)
                .map(model => (
                  <option key={model.id} value={model.model}>{model.model}</option>
                ))}
            </select>
          </div>
        </>
      )}

      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
        <input
          type="checkbox"
          checked={props.allowFallback}
          onChange={(event) => props.onFallbackChange(event.target.checked)}
        />
        Allow model fallback
      </label>
    </fieldset>
  )
}
