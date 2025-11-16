import { useState } from 'react'
import { Switch } from './ui/switch'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Power } from 'lucide-react'
import * as api from '../api'

interface ControlPanelProps {
  onLog: (message: string, detail?: any) => void
  onConfigReceived: (config: string | null) => void
  onInstanceStateChange: (isOn: boolean) => void
}

export function ControlPanel({ onLog, onConfigReceived, onInstanceStateChange }: ControlPanelProps) {
  const [loading, setLoading] = useState(false)
  const [isInstanceOn, setIsInstanceOn] = useState(false)

  const handleToggleInstance = async (checked: boolean) => {
    setLoading(true)
    try {
      if (checked) {
        const response = await api.startInstance()
        onLog('Start instance request completed', response)
        setIsInstanceOn(true)
        onInstanceStateChange(true)
      } else {
        const response = await api.stopInstance()
        onLog('Stop instance request completed', response)
        setIsInstanceOn(false)
        onInstanceStateChange(false)
        onConfigReceived(null)
      }
    } catch (error) {
      onLog(`Error ${checked ? 'starting' : 'stopping'} instance: ${(error as Error).message}`)
      setIsInstanceOn(!checked)
      onInstanceStateChange(!checked)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>VPN Instance Control</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between p-6 bg-background/50 rounded-lg">
          <div className="flex items-center gap-4">
            <Power className={`h-8 w-8 ${isInstanceOn ? 'text-accent' : 'text-gray-500'}`} />
            <div>
              <h3 className="text-xl font-semibold">
                <span className="hidden sm:inline">{isInstanceOn ? 'Instance Running' : 'Instance Stopped'}</span>
                <span className="sm:hidden">{isInstanceOn ? 'Running' : 'Stopped'}</span>
              </h3>
              <p className="text-sm text-gray-400">
                {isInstanceOn ? 'VPN server is active' : 'VPN server is offline'}
              </p>
            </div>
          </div>
          <Switch
            checked={isInstanceOn}
            onCheckedChange={handleToggleInstance}
            disabled={loading}
          />
        </div>
      </CardContent>
    </Card>
  )
}
