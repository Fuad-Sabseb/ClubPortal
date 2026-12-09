import { useQuery } from '@tanstack/react-query';

interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}

export default function App() {
  const { data, isLoading, isError } = useQuery<HealthResponse>({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health');
      return res.json();
    },
  });

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900">JUSU Portal</h1>
        <p className="mt-2 text-sm text-gray-600">
          Jimma University Student Club Management &amp; Membership Portal
        </p>
        <div className="mt-6 rounded-lg bg-gray-50 border border-gray-200 p-4 text-left text-sm">
          <div className="font-medium text-gray-700 mb-1">System Health</div>
          {isLoading && <p className="text-gray-500">Checking backend &amp; database...</p>}
          {isError && (
            <p className="text-red-600">API unreachable. Start the server on port 5000.</p>
          )}
          {data && (
            <div className="space-y-1 text-gray-700">
              <div>
                API Status:{' '}
                <span className="font-semibold text-blue-600">{data.status}</span>
              </div>
              <div>
                Database:{' '}
                <span
                  className={`font-semibold ${
                    data.database === 'connected' ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {data.database}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
