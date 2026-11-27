import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { projects } from '../../../src/content/projects.ts';
import { ProjectPage } from '../../../src/project/ProjectPage.tsx';

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const project = projects.find((p) => p.id === id);
  return { title: project ? `${project.title} · Portfolio` : 'Portfolio' };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const index = projects.findIndex((p) => p.id === id);
  if (index < 0) notFound();
  return <ProjectPage project={projects[index]} index={index} next={projects[(index + 1) % projects.length]} />;
}
