import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Compass, ArrowLeft, Home } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NotFoundPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <div className='relative flex items-center justify-center min-h-screen px-6 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/50'>
      <div className='absolute inset-0 pointer-events-none bg-[radial-gradient(#c7d2fe_1px,transparent_1px)] bg-[length:16px_16px] opacity-20' />
      <div className='relative text-center max-w-md'>
        <div className='inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/30 mb-8'>
          <Compass className='w-10 h-10 text-white' strokeWidth={2} />
        </div>
        <p className='text-sm font-semibold text-indigo-600 uppercase tracking-widest mb-2'>Error 404</p>
        <h1 className='text-3xl font-semibold text-slate-900 tracking-tight mb-3'>
          Page not found
        </h1>
        <p className='text-sm text-indigo-600/70 mb-10'>
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className='flex flex-col sm:flex-row items-center justify-center gap-3'>
          <button
            type='button'
            onClick={() => navigate(-1)}
            className='inline-flex items-center gap-2 h-11 px-6 border-2 border-indigo-200 rounded-xl bg-white text-indigo-700 text-sm font-semibold hover:bg-indigo-50 transition-all duration-200'
          >
            <ArrowLeft className='w-4 h-4' />
            Go back
          </button>
          <Link
            to={isAuthenticated ? '/dashboard' : '/'}
            className='inline-flex items-center gap-2 h-11 px-6 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-indigo-500/30 transition-all duration-200'
          >
            <Home className='w-4 h-4' />
            {isAuthenticated ? 'Go to dashboard' : 'Go home'}
          </Link>
        </div>
      </div>
    </div>
  )
}

export default NotFoundPage
