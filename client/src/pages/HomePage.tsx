import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}

export function HomePage() {
  const { user, activeClubCount } = useAuth();
  const { data, isLoading, isError } = useQuery<HealthResponse>({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health');
      return res.json();
    },
  });

  return (
    <div>
      {/* Hero Section matching Figure 6 of OOSE final.pdf */}
      <section className="bg-white border-b border-gray-200 py-14 px-6 text-center">
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
          Find your community at Jimma University
        </h1>
        <p className="mt-2.5 text-base text-gray-500">
          Join one of our 20+ student-led organizations.
        </p>
        {!user ? (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to="/register"
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              Get Started
            </Link>
            <Link
              to="/login"
              className="px-5 py-2.5 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <div className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-50 text-blue-700 text-sm font-medium">
            Signed in as {user.fullName} &middot; Active Clubs: {activeClubCount} / 5
          </div>
        )}
      </section>

      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-sm font-semibold text-gray-700 mb-2">System Health</h2>
          {isLoading && <p className="text-sm text-gray-500">Checking backend &amp; database...</p>}
          {isError && (
            <p className="text-sm text-red-600">API unreachable. Start the server on port 5000.</p>
          )}
          {data && (
            <div className="flex flex-wrap gap-6 text-sm text-gray-700">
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
