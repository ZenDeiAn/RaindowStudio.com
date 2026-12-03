import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import Home from '@/pages/Home';
import NotFound from '@/pages/NotFound';
import { Layout } from './Layout';
import { RouteError } from './RouteError';

// Home is eager (fastest first paint); every other page is its own lazy chunk.
const page = (load: () => Promise<{ default: React.ComponentType }>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default }),
});

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      { path: 'blog', ...page(() => import('@/pages/Blog')) },
      { path: 'blog/:slug', ...page(() => import('@/pages/Post')) },
      { path: 'gallery', ...page(() => import('@/pages/Gallery')) },
      { path: 'gallery/:photoId', ...page(() => import('@/pages/Gallery')) },
      { path: 'studio', ...page(() => import('@/pages/Studio')) },
      { path: 'about', ...page(() => import('@/pages/About')) },
      { path: 'widgets', ...page(() => import('@/pages/Widgets')) },
      { path: 'widgets/:id', ...page(() => import('@/pages/WidgetPage')) },
      { path: 'search', ...page(() => import('@/pages/Search')) },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
