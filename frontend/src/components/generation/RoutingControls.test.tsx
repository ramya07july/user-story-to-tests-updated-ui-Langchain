import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RoutingControls } from './RoutingControls'

const catalog = {
  defaultRoutingMode: 'auto' as const,
  allowSpecificSelection: true,
  allowFallbackDefault: true,
  models: [
    { id: 'groq', provider: 'groq' as const, model: 'groq-model', enabled: true, contextClass: 'standard' as const },
    { id: 'openai', provider: 'openai' as const, model: 'openai-model', enabled: true, contextClass: 'standard' as const }
  ]
}

const baseProps = {
  catalog,
  isCatalogLoading: false,
  routingMode: 'auto' as const,
  complexityOverride: '' as const,
  preferredProvider: '' as const,
  preferredModel: '',
  allowFallback: true,
  onRoutingModeChange: vi.fn(),
  onComplexityChange: vi.fn(),
  onProviderChange: vi.fn(),
  onModelChange: vi.fn(),
  onFallbackChange: vi.fn()
}

describe('RoutingControls', () => {
  it('shows automatic routing and fallback controls', () => {
    render(<RoutingControls {...baseProps} />)
    expect(screen.getByLabelText('Routing mode')).toHaveValue('auto')
    expect(screen.getByLabelText('Allow model fallback')).toBeChecked()
  })

  it('shows provider and model controls for specific routing', () => {
    render(<RoutingControls
      {...baseProps}
      routingMode="specific"
      preferredProvider="openai"
      preferredModel="openai-model"
    />)
    expect(screen.getByLabelText('Provider')).toHaveValue('openai')
    expect(screen.getByLabelText('Model')).toHaveValue('openai-model')
  })
})
