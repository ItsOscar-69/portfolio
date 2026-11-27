import { notFound } from 'next/navigation';
import { projects } from '../../../src/content/projects.ts';

// A placeholder until the project page's sections arrive.
export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = projects.find((p) => p.id === id);
  if (!project) notFound();
  return <h1>{project.title}</h1>;
}
