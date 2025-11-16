import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { QrCode } from 'lucide-react'

interface ConfigDisplayProps {
  peerConfig: string | null
}

export function ConfigDisplay({ peerConfig }: ConfigDisplayProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Peer Configuration</CardTitle>
        <CardDescription>
          Scan this QR code with your WireGuard client to connect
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
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <QrCode className="h-16 w-16 mb-4 opacity-50" />
            <p>No configuration available</p>
            <p className="text-sm">Start an instance and fetch the config</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
