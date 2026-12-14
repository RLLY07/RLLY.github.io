import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { SiteLayout } from './components/SiteLayout'
import { ContactPage } from './pages/ContactPage'
import {
  AuthPage,
  HomePage,
  ManageEntryPage,
  NotFoundPage,
  ResourceDetailPage,
  ResourceListPage,
} from './pages/PortfolioPages'
import './App.css'

function PortfolioRoutes() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="projecten" element={<ResourceListPage kind="project" />} />
        <Route path="projecten/:id" element={<ResourceDetailPage kind="project" />} />
        <Route path="blogposts" element={<ResourceListPage kind="blogpost" />} />
        <Route path="blogposts/:id" element={<ResourceDetailPage kind="blogpost" />} />
        <Route path="login" element={<AuthPage />} />
        <Route path="registreren" element={<AuthPage registering />} />
        <Route path="beheer/projecten/nieuw" element={<ManageEntryPage kind="project" />} />
        <Route path="beheer/projecten/:id/bewerken" element={<ManageEntryPage kind="project" editing />} />
        <Route path="beheer/blogposts/nieuw" element={<ManageEntryPage kind="blogpost" />} />
        <Route path="beheer/blogposts/:id/bewerken" element={<ManageEntryPage kind="blogpost" editing />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortfolioRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
