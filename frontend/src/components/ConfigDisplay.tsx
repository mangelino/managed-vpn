import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { QrCode, Download } from 'lucide-react'

interface ConfigDisplayProps {
  peerConfig: string | null
  onFetchConfig: () => Promise<void>
  isInstanceOn: boolean
}

export function ConfigDisplay({ peerConfig, onFetchConfig, isInstanceOn }: ConfigDisplayProps) {
  const [loading, setLoading] = useState(false)

  const handleClick = async () => {
    if (!isInstanceOn || peerConfig) return
    
    setLoading(true)
    try {
      await onFetchConfig()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Peer Configuration</CardTitle>
        <CardDescription>
          {peerConfig 
            ? 'Scan this QR code with your WireGuard client to connect'
            : 'Click below to fetch your configuration'
          }
        </CardDescription>
      </CardHeader>
      <CardContent>
        {peerConfig ? (
          <div className="flex justify-center">
            <img
              src={`data:image/png;base64,${peerConfig}`}
              alt="WireGuard peer QR code"
              className="rounded-lg border bg-white p-4 max-w-sm"
            />
          </div>
        ) : (
          <button
            onClick={handleClick}
            disabled={!isInstanceOn || loading}
            className="w-full flex flex-col items-center justify-center py-12 text-gray-400 hover:text-gray-300 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 rounded-lg hover:bg-background/50"
          >
            {loading ? (
              <>
                <Download className="h-16 w-16 mb-4 opacity-50 animate-pulse" />
                <p>Fetching configuration...</p>
              </>
            ) : (
              <>
                <QrCode className="h-16 w-16 mb-4 opacity-50" />
                <p>{isInstanceOn ? 'Click to fetch configuration' : 'Start instance to fetch config'}</p>
                <p className="text-sm mt-1">
                  {isInstanceOn ? 'Get your WireGuard QR code' : 'Instance must be running'}
                </p>
              </>
            )}
          </button>
        )}
      </CardContent>
    </Card>
  )
}
