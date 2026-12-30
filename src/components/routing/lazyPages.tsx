import { lazy } from 'react';
import { collectionsEnabled } from '@/features/collections/flags';
import NotFound from '@/pages/NotFound';

export const RootRoute = lazy(() =>
  import('@/components/auth/RootRoute').then(module => ({ default: module.RootRoute }))
);
export const About = lazy(() => import('@/pages/About'));
export const ConfirmPasswordReset = lazy(() => import('@/pages/ConfirmPasswordReset'));
export const EmailConfirmation = lazy(() => import('@/pages/EmailConfirmation'));
export const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
export const LinksPage = lazy(() => import('@/pages/LinksPage'));
export const Login = lazy(() => import('@/pages/Login'));
export const Privacy = lazy(() => import('@/pages/Privacy'));
export const Register = lazy(() => import('@/pages/Register'));
export const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
export const Terms = lazy(() => import('@/pages/Terms'));
export const VerifyEmail = lazy(() => import('@/pages/VerifyEmail'));

export const Overview = lazy(() => import('@/pages/Overview'));
export const SearchLibrary = lazy(() => import('@/preview/SearchLibrary'));
export const CollectionsPage = collectionsEnabled()
  ? lazy(() => import('@/pages/CollectionsPage'))
  : NotFound;
export const Dashboard = lazy(() => import('@/pages/Dashboard'));
export const NewProject = lazy(() => import('@/pages/NewProjectRouter'));
export const ProjectDetail = lazy(() => import('@/pages/ProjectDetail'));
export const EditProject = lazy(() => import('@/pages/EditProject'));
export const ChangePassword = lazy(() => import('@/pages/ChangePassword.tsx'));
export const ChangeEmail = lazy(() => import('@/pages/ChangeEmail'));
export const ConfirmEmailChange = lazy(() => import('@/pages/ConfirmEmailChange'));
export const DeleteAccount = lazy(() => import('@/pages/DeleteAccount'));
export const Options = lazy(() => import('@/pages/Options'));
export const CompanyList = lazy(() => import('@/pages/CompanyList'));
export const ArtistList = lazy(() => import('@/pages/ArtistList'));
export const TagList = lazy(() => import('@/pages/TagList'));
export const BookPublisherList = lazy(() => import('@/pages/BookPublisherList'));
export const BookIllustratorList = lazy(() => import('@/pages/BookIllustratorList'));
export const ColoringMediumList = lazy(() => import('@/pages/ColoringMediumList'));
export const Support = lazy(() => import('@/pages/Support'));
export const SupportSuccess = lazy(() => import('@/pages/SupportSuccess'));
export const ProjectRandomizer = lazy(() => import('@/pages/ProjectRandomizer'));
export const Stats = lazy(() => import('@/pages/Stats'));
export const NotesFeedPage = lazy(() => import('@/pages/NotesFeedPage'));
export const ColoringDashboard = lazy(() => import('@/pages/ColoringDashboard'));
export const EditColoringBook = lazy(() => import('@/pages/EditColoringBook'));
export const ColoringBookDetail = lazy(() => import('@/pages/ColoringBookDetail'));
export const ColoringPageDetail = lazy(() => import('@/pages/ColoringPageDetail'));
export const ColoringPageColors = lazy(() => import('@/pages/ColoringPageColors'));
