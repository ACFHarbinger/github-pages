import React from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import SectionHeading from '@/src/frameworks/react/components/ui/SectionHeading';
import GlassCard from '@/src/frameworks/react/components/ui/GlassCard';
import { buildProjectCatalog } from '@/lib/content/projectCatalog';
import ProjectExplorer from '@/src/frameworks/react/components/projects/ProjectExplorer';
import ResponsiveImage from '@/src/frameworks/react/components/image/ResponsiveImage';
import { mediaCatalog } from '@/src/media/catalog';

export default function ProjectsPage() {
  const projects = buildProjectCatalog();
  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-6xl mx-auto pb-16">
      
       {/* Hero Image */}
       <div className="flex justify-center mb-8">
        <div className="relative w-full aspect-[21/9] rounded-2xl overflow-hidden shadow-2xl border border-white/20 dark:border-slate-700/50">
          <ResponsiveImage
            image={mediaCatalog['projects-hero']}
            sizes="(min-width: 56rem) 56rem, 100vw"
            className="object-cover w-full h-full hover:scale-105 transition-transform duration-700"
          />
        </div>
      </div>

      <div className="text-center mb-12">
        <h1 className="text-4xl font-display font-bold text-slate-900 dark:text-white">Projects</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-2">A showcase of my research, development, and engineering work.</p>
      </div>

      <ProjectExplorer projects={projects} />

       {/* Bibliography */}
      <section>
        <SectionHeading title="Bibliography" icon={<FileText className="text-slate-500" />} />
        <GlassCard className="p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-3">WSmart Route+ References</h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400 list-disc list-inside">
                <li>
                    <strong className="text-slate-700 dark:text-slate-300">An Introduction to Deep Reinforcement Learning</strong> - François-Lavet, V., et al. (2018). 
                    <Link href="http://doi.org/10.1561/2200000071" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        DOI
                    </Link>
                </li>
                 <li>
                    <strong className="text-slate-700 dark:text-slate-300">Reinforcement Learning for Combinatorial Optimization: A Survey</strong> - Mazyavkina, N., et al. (2020). 
                    <Link href="http://arxiv.org/abs/2003.03600" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        arXiv
                    </Link>
                </li>
                <li>
                    <strong className="text-slate-700 dark:text-slate-300">Solving capacitated vehicle routing problem with demands as fuzzy random variable</strong> - Singh, V. P., et al. (2023). Soft Comput. 
                    <Link href="http://doi.org/10.1007/s00500-023-08888-1" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        DOI
                    </Link>
                </li>
                 <li>
                    <strong className="text-slate-700 dark:text-slate-300">Deep Reinforcement Learning for Solving the Heterogeneous Capacitated Vehicle Routing Problem</strong> - Li, J., et al. (2022). IEEE Transactions on Cybernetics. 
                    <Link href="http://doi.org/10.1109/TCYB.2021.3111082" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        DOI
                    </Link>
                </li>
                 <li>
                    <strong className="text-slate-700 dark:text-slate-300">The orienteering problem</strong> - Golden, B., et al. (1987). Nav Res Logist. 
                    <Link href="http://doi.org/10.1002/1520-6750(198706)34:3<307::AID-NAV3220340302>3.0.CO;2-D" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        DOI
                    </Link>
                </li>
            </ul>
             <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-6 mb-3">CSE MSc Dissertation References</h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400 list-disc list-inside">
                 <li>
                    <strong className="text-slate-700 dark:text-slate-300">Autoencoders</strong> - Bank, D., et al. (2021). 
                    <Link href="http://arxiv.org/abs/2003.05991" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        arXiv
                    </Link>
                </li>
                 <li>
                    <strong className="text-slate-700 dark:text-slate-300">Geometric Multimodal Contrastive Representation Learning</strong> - Poklukar, P., et al. (2022).
                    <Link href="http://arxiv.org/abs/2202.03390" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        arXiv
                    </Link>
                </li>
                <li>
                    <strong className="text-slate-700 dark:text-slate-300">Self-Supervised Video Representation Learning With Odd-One-Out Networks</strong> - Fernando, B., et al. (2017).
                    <Link href="http://arxiv.org/abs/1611.06646" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        arXiv
                    </Link>
                </li>
                <li>
                    <strong className="text-slate-700 dark:text-slate-300">Multimodal Generative Models for Scalable Weakly-Supervised Learning</strong> - Wu, M., & Goodman, N. (2018).
                    <Link href="http://arxiv.org/abs/1802.05335" target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-sm font-medium text-purple-700 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-300 transition-colors">
                        arXiv
                    </Link>
                </li>
            </ul>
        </GlassCard>
      </section>

    </div>
  );
}
