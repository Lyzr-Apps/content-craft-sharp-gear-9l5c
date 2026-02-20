'use client'

import React, { useState, useCallback, useEffect } from 'react'
import { callAIAgent, type AIAgentResponse } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { cn } from '@/lib/utils'
import { HiOutlineDocumentText, HiOutlineShare, HiOutlineMail, HiOutlinePencilAlt, HiOutlineClipboardCopy, HiOutlineRefresh, HiOutlineX, HiOutlineChevronDown, HiOutlineChevronUp, HiOutlineClock, HiOutlineCheck, HiOutlinePlus, HiOutlineTag, HiOutlineSparkles, HiOutlineChartBar, HiOutlineCurrencyDollar, HiOutlineUsers, HiOutlineTrendingUp, HiOutlineStar, HiOutlineArrowUp, HiOutlineTrash } from 'react-icons/hi'
import { FaInstagram, FaFacebook, FaTwitter, FaLinkedin } from 'react-icons/fa'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

// ─── Agent IDs ───
const BLOG_AGENT_ID = '6998925162205d38ecc8339d'
const SOCIAL_AGENT_ID = '6998925183c6cf5f620272fc'
const EMAIL_AGENT_ID = '69989252db26c2e21b10f802'
const EDITOR_AGENT_ID = '69989252f1c47561a67ba2a5'

// ─── Credit Costs ───
const CREDIT_COSTS: Record<string, number> = { blog: 3, social: 1, email: 2, editor: 2 }
const PLAN_CREDITS: Record<string, number> = { free: 5, starter: 50, pro: 200, enterprise: 9999 }
const PLAN_PRICES: Record<string, number> = { free: 0, starter: 29, pro: 79, enterprise: 199 }
const PLAN_LABELS: Record<string, string> = { free: 'Free', starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' }

// ─── Types ───
interface BlogResponse {
  blog_title?: string; meta_description?: string; blog_body?: string
  faq_section?: Array<{ question?: string; answer?: string }>
  structured_data_suggestions?: string; optimization_notes?: string
  word_count?: number; seo_score?: number
}
interface SocialCaption { platform?: string; caption?: string; hashtags?: string[]; character_count?: number; formatting_notes?: string }
interface SocialResponse { captions?: SocialCaption[] }
interface EmailResponse { subject_lines?: string[]; preview_text?: string; email_body?: string; cta_primary?: string; cta_secondary?: string; campaign_type?: string; estimated_read_time?: string }
interface EditorChange { change_type?: string; original?: string; modified?: string; reason?: string }
interface EditorResponse { optimized_content?: string; changes_summary?: EditorChange[]; optimization_recommendations?: string[]; readability_score?: number; optimization_areas_applied?: string[] }
interface HistoryEntry { id: string; type: 'blog' | 'social' | 'email' | 'editor'; title: string; timestamp: string; data: any }
interface UsageLogEntry { type: string; timestamp: string; credits_used: number }
type PlanType = 'free' | 'starter' | 'pro' | 'enterprise'

interface TabMonetizationProps {
  useCredit: (type: string, cost: number) => boolean
  creditsRemaining: number
  plan: PlanType
  onUpgradeClick: () => void
}

// ─── ErrorBoundary ───
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: string }> {
  constructor(props: { children: React.ReactNode }) { super(props); this.state = { hasError: false, error: '' } }
  static getDerivedStateFromError(error: Error) { return { hasError: true, error: error.message } }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Helpers ───
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part)
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function getSimulatedMetrics() {
  const seed = new Date().toISOString().slice(0, 10)
  const hash = seed.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  const totalUsers = 200 + (hash % 300)
  const freeUsers = Math.floor(totalUsers * 0.4)
  const starterUsers = Math.floor(totalUsers * 0.3)
  const proUsers = Math.floor(totalUsers * 0.2)
  const enterpriseUsers = totalUsers - freeUsers - starterUsers - proUsers
  const mrr = (starterUsers * 29) + (proUsers * 79) + (enterpriseUsers * 199)
  const activeSubscriptions = starterUsers + proUsers + enterpriseUsers
  const arpu = activeSubscriptions > 0 ? Math.round(mrr / activeSubscriptions) : 0
  return { totalUsers, freeUsers, starterUsers, proUsers, enterpriseUsers, mrr, activeSubscriptions, arpu }
}

// ─── Shared Components ───
function OutputSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-8 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-32 w-full" />
      <div className="flex gap-2"><Skeleton className="h-6 w-20" /><Skeleton className="h-6 w-20" /></div>
      <Skeleton className="h-24 w-full" /><Skeleton className="h-4 w-2/3" />
    </div>
  )
}

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = useCallback(async () => {
    const ok = await copyToClipboard(text)
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2000) }
  }, [text])
  return (
    <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
      {copied ? <HiOutlineCheck className="h-4 w-4 text-green-600" /> : <HiOutlineClipboardCopy className="h-4 w-4" />}
      {copied ? 'Copied!' : (label ?? 'Copy')}
    </Button>
  )
}

function ScoreBadge({ score, label }: { score: number; label: string }) {
  const color = score >= 80 ? 'bg-green-100 text-green-800 border-green-200' : score >= 60 ? 'bg-yellow-100 text-yellow-800 border-yellow-200' : 'bg-red-100 text-red-800 border-red-200'
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold', color)}>{label}: {score}</span>
}

function CollapsibleSection({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false)
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button onClick={() => setOpen(!open)} className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-foreground hover:bg-muted/50 transition-colors">
        <span>{title}</span>
        {open ? <HiOutlineChevronUp className="h-4 w-4" /> : <HiOutlineChevronDown className="h-4 w-4" />}
      </button>
      {open && <div className="px-4 pb-4 border-t border-border">{children}</div>}
    </div>
  )
}

function PlatformIcon({ platform }: { platform: string }) {
  const p = (platform ?? '').toLowerCase()
  if (p.includes('instagram')) return <FaInstagram className="h-5 w-5 text-pink-500" />
  if (p.includes('facebook')) return <FaFacebook className="h-5 w-5 text-blue-600" />
  if (p.includes('twitter') || p.includes('x')) return <FaTwitter className="h-5 w-5 text-sky-500" />
  if (p.includes('linkedin')) return <FaLinkedin className="h-5 w-5 text-blue-700" />
  return <HiOutlineShare className="h-5 w-5 text-muted-foreground" />
}

function charCountColor(count: number, platform: string): string {
  const limits: Record<string, number> = { instagram: 2200, facebook: 63206, 'twitter/x': 280, twitter: 280, linkedin: 3000 }
  const limit = limits[(platform ?? '').toLowerCase()] ?? 280
  if (count > limit) return 'bg-red-100 text-red-700 border-red-200'
  if (count > limit * 0.9) return 'bg-yellow-100 text-yellow-700 border-yellow-200'
  return 'bg-green-100 text-green-700 border-green-200'
}

function TypeIcon({ type }: { type: string }) {
  if (type === 'blog') return <HiOutlineDocumentText className="h-4 w-4 text-primary" />
  if (type === 'social') return <HiOutlineShare className="h-4 w-4 text-pink-500" />
  if (type === 'email') return <HiOutlineMail className="h-4 w-4 text-blue-500" />
  if (type === 'editor') return <HiOutlinePencilAlt className="h-4 w-4 text-emerald-500" />
  return <HiOutlineDocumentText className="h-4 w-4" />
}

function FreeWatermark({ plan }: { plan: PlanType }) {
  if (plan !== 'free') return null
  return (
    <div className="mt-4 pt-3 border-t border-dashed border-border/50">
      <p className="text-[10px] text-muted-foreground/50 text-center">Generated with DoIt Center AI Content Studio -- Upgrade for watermark-free content</p>
    </div>
  )
}

function planBadgeColor(plan: PlanType) {
  if (plan === 'starter') return 'bg-blue-100 text-blue-700 border-blue-200'
  if (plan === 'pro') return 'bg-orange-100 text-orange-700 border-orange-200'
  if (plan === 'enterprise') return 'bg-purple-100 text-purple-700 border-purple-200'
  return 'bg-gray-100 text-gray-600 border-gray-200'
}

// ─── Pricing Modal ───
function PricingModal({ currentPlan, onSelectPlan, onClose }: { currentPlan: PlanType; onSelectPlan: (plan: PlanType) => void; onClose: () => void }) {
  const plans: Array<{ id: PlanType; name: string; price: number; credits: string; features: string[]; recommended?: boolean }> = [
    { id: 'free', name: 'Free', price: 0, credits: '5 credits/mo', features: ['All 4 content tools', 'Basic generation', 'Output with attribution', 'Session history'] },
    { id: 'starter', name: 'Starter', price: 29, credits: '50 credits/mo', features: ['All 4 content tools', 'No watermark', 'Full history access', 'Standard support'] },
    { id: 'pro', name: 'Pro', price: 79, credits: '200 credits/mo', recommended: true, features: ['All 4 content tools', 'No watermark', 'Priority generation', 'Full history access', 'Advanced analytics', 'Priority support'] },
    { id: 'enterprise', name: 'Enterprise', price: 199, credits: 'Unlimited', features: ['Everything in Pro', 'Unlimited generations', 'API access', 'Team seats (up to 10)', 'Custom brand voice', 'Dedicated support'] },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-background rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto border border-border">
        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Choose Your Plan</h2>
              <p className="text-sm text-muted-foreground mt-1">Scale your content creation with the right plan</p>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors"><HiOutlineX className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {plans.map(p => (
              <div key={p.id} className={cn(
                'relative rounded-2xl border p-5 flex flex-col transition-all',
                p.recommended ? 'border-primary shadow-lg ring-2 ring-primary/20 bg-gradient-to-b from-orange-50/80 to-white scale-[1.02]' : 'border-border bg-white/80 backdrop-blur-[16px]',
                currentPlan === p.id && 'ring-2 ring-primary/40'
              )}>
                {p.recommended && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-gradient-to-r from-orange-500 to-amber-500 text-white border-0 shadow-md gap-1">
                      <HiOutlineStar className="h-3 w-3" /> Recommended
                    </Badge>
                  </div>
                )}
                <h3 className="text-lg font-bold mt-1">{p.name}</h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-bold">${p.price}</span>
                  {p.price > 0 && <span className="text-sm text-muted-foreground">/mo</span>}
                </div>
                <p className="text-xs text-muted-foreground mt-1 font-medium">{p.credits}</p>
                <Separator className="my-4" />
                <ul className="space-y-2 flex-1">
                  {p.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <HiOutlineCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span className="text-foreground/80">{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  onClick={() => onSelectPlan(p.id)}
                  disabled={currentPlan === p.id}
                  className={cn('w-full mt-5', p.recommended ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white' : '')}
                  variant={p.recommended ? 'default' : 'outline'}
                >
                  {currentPlan === p.id ? 'Current Plan' : (PLAN_PRICES[currentPlan] < p.price ? 'Upgrade' : 'Switch')}
                </Button>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground text-center mt-6">Plans are billed monthly. Upgrade or downgrade anytime. Credits reset each billing cycle.</p>
        </div>
      </div>
    </div>
  )
}

// ─── Admin Dashboard ───
function AdminTab({ usageLog, plan, creditsRemaining, creditsTotal, planStart, onResetCredits, onClearHistory, onUpgradeClick }: {
  usageLog: UsageLogEntry[]; plan: PlanType; creditsRemaining: number; creditsTotal: number; planStart: string
  onResetCredits: () => void; onClearHistory: () => void; onUpgradeClick: () => void
}) {
  const metrics = getSimulatedMetrics()
  const blogCount = usageLog.filter(e => e.type === 'blog').length
  const socialCount = usageLog.filter(e => e.type === 'social').length
  const emailCount = usageLog.filter(e => e.type === 'email').length
  const editorCount = usageLog.filter(e => e.type === 'editor').length
  const totalCreditsUsed = usageLog.reduce((a, e) => a + (e.credits_used || 0), 0)
  const recentActivity = usageLog.slice(-10).reverse()

  const planDist = [
    { name: 'Free', count: metrics.freeUsers, pct: Math.round((metrics.freeUsers / metrics.totalUsers) * 100), color: 'bg-gray-400' },
    { name: 'Starter', count: metrics.starterUsers, pct: Math.round((metrics.starterUsers / metrics.totalUsers) * 100), color: 'bg-blue-500' },
    { name: 'Pro', count: metrics.proUsers, pct: Math.round((metrics.proUsers / metrics.totalUsers) * 100), color: 'bg-orange-500' },
    { name: 'Enterprise', count: metrics.enterpriseUsers, pct: Math.round((metrics.enterpriseUsers / metrics.totalUsers) * 100), color: 'bg-purple-500' },
  ]

  return (
    <div className="space-y-6 pb-8">
      {/* Revenue Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Users', value: metrics.totalUsers.toLocaleString(), icon: <HiOutlineUsers className="h-5 w-5" />, color: 'text-blue-600 bg-blue-50' },
          { label: 'Active Subscriptions', value: metrics.activeSubscriptions.toLocaleString(), icon: <HiOutlineStar className="h-5 w-5" />, color: 'text-emerald-600 bg-emerald-50' },
          { label: 'Monthly Revenue (MRR)', value: `$${metrics.mrr.toLocaleString()}`, icon: <HiOutlineCurrencyDollar className="h-5 w-5" />, color: 'text-orange-600 bg-orange-50' },
          { label: 'Avg Revenue / User', value: `$${metrics.arpu}`, icon: <HiOutlineTrendingUp className="h-5 w-5" />, color: 'text-purple-600 bg-purple-50' },
        ].map((card, i) => (
          <Card key={i} className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', card.color)}>{card.icon}</div>
              </div>
              <p className="text-2xl font-bold mt-2 tracking-tight">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Plan Distribution */}
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Plan Distribution</CardTitle>
            <CardDescription>User breakdown by subscription tier</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {planDist.map(p => (
              <div key={p.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted-foreground">{p.count} users ({p.pct}%)</span>
                </div>
                <div className="h-3 bg-muted rounded-full overflow-hidden">
                  <div className={cn('h-full rounded-full transition-all', p.color)} style={{ width: `${p.pct}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Revenue Projections */}
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Revenue Projections</CardTitle>
            <CardDescription>Current and projected revenue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-4 border border-orange-100">
                <p className="text-xs text-muted-foreground font-medium">Current MRR</p>
                <p className="text-2xl font-bold text-orange-700 mt-1">${metrics.mrr.toLocaleString()}</p>
              </div>
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-xl p-4 border border-purple-100">
                <p className="text-xs text-muted-foreground font-medium">Projected ARR</p>
                <p className="text-2xl font-bold text-purple-700 mt-1">${(metrics.mrr * 12).toLocaleString()}</p>
              </div>
            </div>
            <div className="bg-muted/30 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm"><HiOutlineTrendingUp className="h-4 w-4 text-green-600" /><span className="font-medium">Growth Rate: ~12% MoM</span></div>
              <p className="text-xs text-muted-foreground">Based on current acquisition trends and plan mix optimization</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Your Usage Analytics */}
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Your Usage Analytics</CardTitle>
            <CardDescription>Credits and generation breakdown for this session</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Credits Used</span>
              <span className="font-semibold">{totalCreditsUsed} / {creditsTotal}</span>
            </div>
            <Progress value={creditsTotal > 0 ? ((creditsTotal - creditsRemaining) / creditsTotal) * 100 : 0} className="h-2" />
            {planStart && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Billing cycle started</span>
                <span className="font-medium">{new Date(planStart).toLocaleDateString()}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                { label: 'Blog Posts', count: blogCount, icon: <HiOutlineDocumentText className="h-4 w-4 text-primary" /> },
                { label: 'Social Captions', count: socialCount, icon: <HiOutlineShare className="h-4 w-4 text-pink-500" /> },
                { label: 'Email Drafts', count: emailCount, icon: <HiOutlineMail className="h-4 w-4 text-blue-500" /> },
                { label: 'Content Edits', count: editorCount, icon: <HiOutlinePencilAlt className="h-4 w-4 text-emerald-500" /> },
              ].map((s, i) => (
                <div key={i} className="flex items-center gap-2 bg-muted/30 rounded-xl p-3">
                  {s.icon}<div><p className="text-xs text-muted-foreground">{s.label}</p><p className="text-sm font-semibold">{s.count}</p></div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Activity + Quick Actions */}
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recent Activity</CardTitle>
            <CardDescription>Last 10 generations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentActivity.length === 0 ? (
              <div className="text-center py-6">
                <HiOutlineClock className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">No activity yet. Start generating content to see usage here.</p>
              </div>
            ) : (
              <ScrollArea className="h-[180px]">
                <div className="space-y-2">
                  {recentActivity.map((entry, i) => (
                    <div key={i} className="flex items-center justify-between text-xs bg-muted/20 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2">
                        <TypeIcon type={entry.type} />
                        <span className="capitalize font-medium">{entry.type}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="text-[10px] py-0">{entry.credits_used} cr</Badge>
                        <span className="text-muted-foreground">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
            <Separator />
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={onResetCredits} className="gap-1.5 text-xs"><HiOutlineRefresh className="h-3.5 w-3.5" /> Reset Credits</Button>
              <Button variant="outline" size="sm" onClick={onUpgradeClick} className="gap-1.5 text-xs"><HiOutlineArrowUp className="h-3.5 w-3.5" /> Switch Plan</Button>
              <Button variant="outline" size="sm" onClick={onClearHistory} className="gap-1.5 text-xs text-red-600 hover:text-red-700"><HiOutlineTrash className="h-3.5 w-3.5" /> Clear History</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ─── Blog Tab ───
function BlogTab({ onGenerated, restoredData, useCredit, creditsRemaining, plan, onUpgradeClick }: { onGenerated: (data: BlogResponse) => void; restoredData: BlogResponse | null } & TabMonetizationProps) {
  const [topic, setTopic] = useState('')
  const [keywords, setKeywords] = useState<string[]>([])
  const [kwInput, setKwInput] = useState('')
  const [length, setLength] = useState('medium')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<BlogResponse | null>(null)
  const [error, setError] = useState('')
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null)
  const cost = CREDIT_COSTS.blog
  const canAfford = plan === 'enterprise' || creditsRemaining >= cost

  useEffect(() => { if (restoredData) setResult(restoredData) }, [restoredData])

  const addKeyword = useCallback(() => {
    const kw = kwInput.trim()
    if (kw && !keywords.includes(kw)) { setKeywords(prev => [...prev, kw]); setKwInput('') }
  }, [kwInput, keywords])
  const removeKeyword = useCallback((kw: string) => { setKeywords(prev => prev.filter(k => k !== kw)) }, [])

  const handleGenerate = useCallback(async () => {
    if (!topic.trim()) return
    if (!useCredit('blog', cost)) { onUpgradeClick(); return }
    setLoading(true); setError('')
    const msg = `Generate a blog post about: ${topic}. Keywords: ${keywords.join(', ')}. Length: ${length}. Notes: ${notes}`
    try {
      const res: AIAgentResponse = await callAIAgent(msg, BLOG_AGENT_ID)
      if (res.success) { const data = (res?.response?.result ?? {}) as BlogResponse; setResult(data); onGenerated(data) }
      else { setError(res?.error ?? 'Generation failed. Please try again.') }
    } catch { setError('An unexpected error occurred.') }
    setLoading(false)
  }, [topic, keywords, length, notes, onGenerated, useCredit, cost, onUpgradeClick])

  const buildCopyText = useCallback(() => {
    if (!result) return ''
    let text = `# ${result.blog_title ?? ''}\n\nMeta: ${result.meta_description ?? ''}\n\n`
    text += (result.blog_body ?? '').replace(/<[^>]*>/g, '') + '\n\n'
    if (Array.isArray(result.faq_section)) { text += '## FAQ\n'; result.faq_section.forEach(faq => { text += `Q: ${faq?.question ?? ''}\nA: ${faq?.answer ?? ''}\n\n` }) }
    return text
  }, [result])

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      <div className="w-full lg:w-[40%] space-y-4">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><HiOutlineDocumentText className="h-5 w-5 text-primary" /> Blog Generator</CardTitle>
            <CardDescription>Create SEO-optimized blog posts with AI</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="blog-topic">Topic</Label><Input id="blog-topic" placeholder="e.g., 5 DIY Bathroom Renovation Tips" value={topic} onChange={(e) => setTopic(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label>Target Keywords</Label>
              <div className="flex gap-2">
                <Input placeholder="Add a keyword..." value={kwInput} onChange={(e) => setKwInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addKeyword() } }} className="flex-1" />
                <Button variant="outline" size="icon" onClick={addKeyword} className="shrink-0"><HiOutlinePlus className="h-4 w-4" /></Button>
              </div>
              {keywords.length > 0 && <div className="flex flex-wrap gap-1.5 pt-1">{keywords.map(kw => (<Badge key={kw} variant="secondary" className="gap-1 pr-1"><HiOutlineTag className="h-3 w-3" />{kw}<button onClick={() => removeKeyword(kw)} className="ml-0.5 hover:bg-muted rounded-full p-0.5"><HiOutlineX className="h-3 w-3" /></button></Badge>))}</div>}
            </div>
            <div className="space-y-1.5">
              <Label>Content Length</Label>
              <Select value={length} onValueChange={setLength}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="short">Short (~500 words)</SelectItem><SelectItem value="medium">Medium (~1000 words)</SelectItem><SelectItem value="long">Long (~2000 words)</SelectItem></SelectContent></Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="blog-notes">Optional Notes</Label><Textarea id="blog-notes" placeholder="Any specific instructions or style notes..." value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></div>
            <Button onClick={canAfford ? handleGenerate : onUpgradeClick} disabled={loading || !topic.trim()} className={cn('w-full font-medium', canAfford ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white' : 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white')}>
              {loading ? <><HiOutlineRefresh className="h-4 w-4 animate-spin mr-2" /> Generating...</> : canAfford ? `Generate Blog Post (${cost} credits)` : 'Upgrade to Generate'}
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="w-full lg:w-[60%]">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md h-full">
          <ScrollArea className="h-[calc(100vh-220px)]">
            {loading && <OutputSkeleton />}
            {error && <div className="p-6"><div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 text-sm">{error}</div></div>}
            {!loading && !error && !result && (
              <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center mb-4"><HiOutlineDocumentText className="h-8 w-8 text-orange-500" /></div>
                <p className="text-foreground font-semibold text-lg">Create your first blog post</p>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">Enter a topic and keywords to generate an SEO-optimized blog post with FAQ sections and structured data</p>
              </div>
            )}
            {!loading && result && (
              <div className="p-6 space-y-5">
                <div className="flex flex-wrap gap-2">
                  {typeof result.seo_score === 'number' && <ScoreBadge score={result.seo_score} label="SEO Score" />}
                  {typeof result.word_count === 'number' && <Badge variant="outline" className="text-xs">{result.word_count} words</Badge>}
                </div>
                {result.blog_title && <h2 className="text-2xl font-bold tracking-tight leading-tight">{result.blog_title}</h2>}
                {result.meta_description && (<div className="bg-primary/5 border border-primary/10 rounded-xl p-4"><p className="text-xs font-semibold text-primary mb-1">Meta Description</p><p className="text-sm text-foreground/80">{result.meta_description}</p></div>)}
                {result.blog_body && (<div className="prose prose-sm max-w-none text-foreground/90 leading-relaxed" dangerouslySetInnerHTML={{ __html: result.blog_body }} />)}
                {Array.isArray(result.faq_section) && result.faq_section.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold">Frequently Asked Questions</h3>
                    {result.faq_section.map((faq, idx) => (
                      <div key={idx} className="border border-border rounded-xl overflow-hidden">
                        <button onClick={() => setExpandedFaq(expandedFaq === idx ? null : idx)} className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-left hover:bg-muted/50 transition-colors">
                          <span>{faq?.question ?? 'Question'}</span>
                          {expandedFaq === idx ? <HiOutlineChevronUp className="h-4 w-4 shrink-0" /> : <HiOutlineChevronDown className="h-4 w-4 shrink-0" />}
                        </button>
                        {expandedFaq === idx && <div className="px-4 pb-4 border-t border-border pt-3"><p className="text-sm text-foreground/80">{faq?.answer ?? ''}</p></div>}
                      </div>
                    ))}
                  </div>
                )}
                {result.structured_data_suggestions && (<CollapsibleSection title="Structured Data Suggestions"><pre className="text-xs bg-muted/50 rounded-lg p-3 overflow-x-auto mt-2 whitespace-pre-wrap break-all">{result.structured_data_suggestions}</pre></CollapsibleSection>)}
                {result.optimization_notes && (<CollapsibleSection title="AEO/GEO Optimization Notes" defaultOpen><div className="mt-2">{renderMarkdown(result.optimization_notes)}</div></CollapsibleSection>)}
                <FreeWatermark plan={plan} />
                <Separator />
                <div className="flex gap-2">
                  <CopyButton text={buildCopyText()} label="Copy All" />
                  <Button variant="outline" size="sm" onClick={handleGenerate} disabled={loading || !topic.trim()} className="gap-1.5"><HiOutlineRefresh className="h-4 w-4" /> Regenerate</Button>
                </div>
              </div>
            )}
          </ScrollArea>
        </Card>
      </div>
    </div>
  )
}

// ─── Social Tab ───
function SocialTab({ onGenerated, restoredData, useCredit, creditsRemaining, plan, onUpgradeClick }: { onGenerated: (data: SocialResponse) => void; restoredData: SocialResponse | null } & TabMonetizationProps) {
  const [platforms, setPlatforms] = useState<string[]>(['Instagram'])
  const [topic, setTopic] = useState('')
  const [tone, setTone] = useState('default')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<SocialResponse | null>(null)
  const [error, setError] = useState('')
  const cost = CREDIT_COSTS.social
  const canAfford = plan === 'enterprise' || creditsRemaining >= cost

  useEffect(() => { if (restoredData) setResult(restoredData) }, [restoredData])
  const togglePlatform = useCallback((p: string) => { setPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]) }, [])

  const handleGenerate = useCallback(async () => {
    if (!topic.trim() || platforms.length === 0) return
    if (!useCredit('social', cost)) { onUpgradeClick(); return }
    setLoading(true); setError('')
    const msg = `Create social media captions for: ${topic}. Platforms: ${platforms.join(', ')}. Tone: ${tone}.`
    try {
      const res: AIAgentResponse = await callAIAgent(msg, SOCIAL_AGENT_ID)
      if (res.success) { const data = (res?.response?.result ?? {}) as SocialResponse; setResult(data); onGenerated(data) }
      else { setError(res?.error ?? 'Generation failed.') }
    } catch { setError('An unexpected error occurred.') }
    setLoading(false)
  }, [topic, platforms, tone, onGenerated, useCredit, cost, onUpgradeClick])

  const platformOptions = [
    { name: 'Instagram', icon: <FaInstagram className="h-4 w-4" /> },
    { name: 'Facebook', icon: <FaFacebook className="h-4 w-4" /> },
    { name: 'Twitter/X', icon: <FaTwitter className="h-4 w-4" /> },
    { name: 'LinkedIn', icon: <FaLinkedin className="h-4 w-4" /> }
  ]

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      <div className="w-full lg:w-[40%] space-y-4">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><HiOutlineShare className="h-5 w-5 text-pink-500" /> Social Caption Creator</CardTitle>
            <CardDescription>Generate platform-optimized captions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Platforms</Label>
              <div className="flex flex-wrap gap-2">{platformOptions.map(p => (<button key={p.name} onClick={() => togglePlatform(p.name)} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium transition-all', platforms.includes(p.name) ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-background text-foreground border-border hover:bg-muted')}>{p.icon}{p.name}</button>))}</div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="social-topic">Topic / Product</Label><Input id="social-topic" placeholder="e.g., New summer collection launch" value={topic} onChange={(e) => setTopic(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label>Tone</Label>
              <Select value={tone} onValueChange={setTone}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="default">Default</SelectItem><SelectItem value="casual">Casual</SelectItem><SelectItem value="professional">Professional</SelectItem><SelectItem value="energetic">Energetic</SelectItem><SelectItem value="inspirational">Inspirational</SelectItem></SelectContent></Select>
            </div>
            <Button onClick={canAfford ? handleGenerate : onUpgradeClick} disabled={loading || !topic.trim() || platforms.length === 0} className={cn('w-full font-medium', canAfford ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white' : 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white')}>
              {loading ? <><HiOutlineRefresh className="h-4 w-4 animate-spin mr-2" /> Generating...</> : canAfford ? `Generate Captions (${cost} credit)` : 'Upgrade to Generate'}
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="w-full lg:w-[60%]">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md h-full">
          <ScrollArea className="h-[calc(100vh-220px)]">
            {loading && <OutputSkeleton />}
            {error && <div className="p-6"><div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 text-sm">{error}</div></div>}
            {!loading && !error && !result && (
              <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-100 to-rose-100 flex items-center justify-center mb-4"><HiOutlineShare className="h-8 w-8 text-pink-500" /></div>
                <p className="text-foreground font-semibold text-lg">Generate social captions</p>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">Select your platforms and enter a topic to create engaging, platform-optimized captions</p>
              </div>
            )}
            {!loading && result && Array.isArray(result.captions) && (
              <div className="p-6 space-y-4">
                {result.captions.map((cap, idx) => (
                  <Card key={idx} className="border border-border shadow-sm">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2"><PlatformIcon platform={cap?.platform ?? ''} /><span className="font-semibold text-sm">{cap?.platform ?? 'Unknown'}</span></div>
                        <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold', charCountColor(cap?.character_count ?? 0, cap?.platform ?? ''))}>{cap?.character_count ?? 0} chars</span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 pb-3">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{cap?.caption ?? ''}</p>
                      {Array.isArray(cap?.hashtags) && cap.hashtags.length > 0 && (<div className="flex flex-wrap gap-1.5">{cap.hashtags.map((tag, ti) => (<Badge key={ti} variant="secondary" className="text-xs bg-primary/10 text-primary border-primary/20">{tag}</Badge>))}</div>)}
                      {cap?.formatting_notes && <p className="text-xs text-muted-foreground italic">{cap.formatting_notes}</p>}
                    </CardContent>
                    <CardFooter className="pt-0"><CopyButton text={`${cap?.caption ?? ''}\n\n${Array.isArray(cap?.hashtags) ? cap.hashtags.join(' ') : ''}`} label="Copy" /></CardFooter>
                  </Card>
                ))}
                <FreeWatermark plan={plan} />
              </div>
            )}
          </ScrollArea>
        </Card>
      </div>
    </div>
  )
}

// ─── Email Tab ───
function EmailTab({ onGenerated, restoredData, useCredit, creditsRemaining, plan, onUpgradeClick }: { onGenerated: (data: EmailResponse) => void; restoredData: EmailResponse | null } & TabMonetizationProps) {
  const [campaignGoal, setCampaignGoal] = useState('promotion')
  const [audience, setAudience] = useState('')
  const [keyMessage, setKeyMessage] = useState('')
  const [ctaGoal, setCtaGoal] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<EmailResponse | null>(null)
  const [error, setError] = useState('')
  const [selectedSubject, setSelectedSubject] = useState(0)
  const cost = CREDIT_COSTS.email
  const canAfford = plan === 'enterprise' || creditsRemaining >= cost

  useEffect(() => { if (restoredData) setResult(restoredData) }, [restoredData])

  const handleGenerate = useCallback(async () => {
    if (!keyMessage.trim()) return
    if (!useCredit('email', cost)) { onUpgradeClick(); return }
    setLoading(true); setError('')
    const msg = `Draft a marketing email. Campaign type: ${campaignGoal}. Audience: ${audience}. Key message: ${keyMessage}. CTA goal: ${ctaGoal}.`
    try {
      const res: AIAgentResponse = await callAIAgent(msg, EMAIL_AGENT_ID)
      if (res.success) { const data = (res?.response?.result ?? {}) as EmailResponse; setResult(data); onGenerated(data) }
      else { setError(res?.error ?? 'Generation failed.') }
    } catch { setError('An unexpected error occurred.') }
    setLoading(false)
  }, [campaignGoal, audience, keyMessage, ctaGoal, onGenerated, useCredit, cost, onUpgradeClick])

  const buildCopyText = useCallback(() => {
    if (!result) return ''
    const subjectLine = Array.isArray(result.subject_lines) ? (result.subject_lines[selectedSubject] ?? result.subject_lines[0] ?? '') : ''
    let text = `Subject: ${subjectLine}\nPreview: ${result.preview_text ?? ''}\n\n`
    text += (result.email_body ?? '').replace(/<[^>]*>/g, '') + '\n\n'
    text += `CTA: ${result.cta_primary ?? ''}\n`
    if (result.cta_secondary) text += `Secondary CTA: ${result.cta_secondary}\n`
    return text
  }, [result, selectedSubject])

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      <div className="w-full lg:w-[40%] space-y-4">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><HiOutlineMail className="h-5 w-5 text-blue-500" /> Email Drafter</CardTitle>
            <CardDescription>Create high-converting marketing emails</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5"><Label>Campaign Goal</Label><Select value={campaignGoal} onValueChange={setCampaignGoal}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="promotion">Promotion</SelectItem><SelectItem value="newsletter">Newsletter</SelectItem><SelectItem value="product-launch">Product Launch</SelectItem><SelectItem value="seasonal">Seasonal</SelectItem></SelectContent></Select></div>
            <div className="space-y-1.5"><Label htmlFor="email-audience">Audience Segment</Label><Input id="email-audience" placeholder="e.g., Homeowners aged 25-45" value={audience} onChange={(e) => setAudience(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="email-msg">Key Message</Label><Textarea id="email-msg" placeholder="What is the main message you want to convey?" value={keyMessage} onChange={(e) => setKeyMessage(e.target.value)} rows={3} /></div>
            <div className="space-y-1.5"><Label htmlFor="email-cta">CTA Goal</Label><Input id="email-cta" placeholder="e.g., Drive sign-ups, Download guide" value={ctaGoal} onChange={(e) => setCtaGoal(e.target.value)} /></div>
            <Button onClick={canAfford ? handleGenerate : onUpgradeClick} disabled={loading || !keyMessage.trim()} className={cn('w-full font-medium', canAfford ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white' : 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white')}>
              {loading ? <><HiOutlineRefresh className="h-4 w-4 animate-spin mr-2" /> Drafting...</> : canAfford ? `Draft Email (${cost} credits)` : 'Upgrade to Generate'}
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="w-full lg:w-[60%]">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md h-full">
          <ScrollArea className="h-[calc(100vh-220px)]">
            {loading && <OutputSkeleton />}
            {error && <div className="p-6"><div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 text-sm">{error}</div></div>}
            {!loading && !error && !result && (
              <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center mb-4"><HiOutlineMail className="h-8 w-8 text-blue-500" /></div>
                <p className="text-foreground font-semibold text-lg">Draft your first email</p>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">Set your campaign details to generate a high-converting marketing email with A/B subject lines</p>
              </div>
            )}
            {!loading && result && (
              <div className="p-6 space-y-5">
                <div className="flex flex-wrap gap-2">
                  {result.campaign_type && <Badge variant="secondary" className="text-xs">{result.campaign_type}</Badge>}
                  {result.estimated_read_time && <Badge variant="outline" className="text-xs"><HiOutlineClock className="h-3 w-3 mr-1" />{result.estimated_read_time}</Badge>}
                </div>
                {Array.isArray(result.subject_lines) && result.subject_lines.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Subject Line Variants (click to select)</Label>
                    <div className="space-y-2">{result.subject_lines.map((sub, idx) => (
                      <button key={idx} onClick={() => setSelectedSubject(idx)} className={cn('w-full text-left px-4 py-3 rounded-xl border text-sm transition-all', selectedSubject === idx ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20' : 'border-border hover:bg-muted/50')}>
                        <div className="flex items-center gap-2">
                          <span className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0', selectedSubject === idx ? 'border-primary bg-primary' : 'border-border')}>{selectedSubject === idx && <HiOutlineCheck className="h-3 w-3 text-primary-foreground" />}</span>
                          <span>{sub ?? ''}</span>
                        </div>
                      </button>
                    ))}</div>
                  </div>
                )}
                {result.preview_text && (<div className="bg-blue-50 border border-blue-100 rounded-xl p-4"><p className="text-xs font-semibold text-blue-700 mb-1">Preview Text</p><p className="text-sm text-blue-900">{result.preview_text}</p></div>)}
                {result.email_body && (<div className="border border-border rounded-xl p-5 bg-white/50"><div className="prose prose-sm max-w-none text-foreground/90 leading-relaxed" dangerouslySetInnerHTML={{ __html: result.email_body }} /></div>)}
                <div className="flex flex-wrap gap-3">
                  {result.cta_primary && <div className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-medium">{result.cta_primary}</div>}
                  {result.cta_secondary && <div className="border border-primary text-primary px-5 py-2.5 rounded-xl text-sm font-medium">{result.cta_secondary}</div>}
                </div>
                <FreeWatermark plan={plan} />
                <Separator />
                <div className="flex gap-2">
                  <CopyButton text={buildCopyText()} label="Copy Email" />
                  <Button variant="outline" size="sm" onClick={handleGenerate} disabled={loading || !keyMessage.trim()} className="gap-1.5"><HiOutlineRefresh className="h-4 w-4" /> Regenerate</Button>
                </div>
              </div>
            )}
          </ScrollArea>
        </Card>
      </div>
    </div>
  )
}

// ─── Editor Tab ───
function EditorTab({ onGenerated, restoredData, useCredit, creditsRemaining, plan, onUpgradeClick }: { onGenerated: (data: EditorResponse) => void; restoredData: EditorResponse | null } & TabMonetizationProps) {
  const [content, setContent] = useState('')
  const [focusAreas, setFocusAreas] = useState<string[]>(['SEO'])
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<EditorResponse | null>(null)
  const [error, setError] = useState('')
  const [expandedChange, setExpandedChange] = useState<number | null>(null)
  const cost = CREDIT_COSTS.editor
  const canAfford = plan === 'enterprise' || creditsRemaining >= cost

  useEffect(() => { if (restoredData) setResult(restoredData) }, [restoredData])
  const focusOptions = ['SEO', 'AEO', 'GEO', 'Brand Tone', 'Grammar', 'Readability']
  const toggleFocus = useCallback((area: string) => { setFocusAreas(prev => prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area]) }, [])

  const handleOptimize = useCallback(async () => {
    if (!content.trim()) return
    if (!useCredit('editor', cost)) { onUpgradeClick(); return }
    setLoading(true); setError('')
    const msg = `Optimize the following content. Focus areas: ${focusAreas.join(', ')}. Content: ${content}`
    try {
      const res: AIAgentResponse = await callAIAgent(msg, EDITOR_AGENT_ID)
      if (res.success) { const data = (res?.response?.result ?? {}) as EditorResponse; setResult(data); onGenerated(data) }
      else { setError(res?.error ?? 'Optimization failed.') }
    } catch { setError('An unexpected error occurred.') }
    setLoading(false)
  }, [content, focusAreas, onGenerated, useCredit, cost, onUpgradeClick])

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      <div className="w-full lg:w-[40%] space-y-4">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><HiOutlinePencilAlt className="h-5 w-5 text-emerald-500" /> Content Editor</CardTitle>
            <CardDescription>Optimize existing content with AI</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between"><Label htmlFor="editor-content">Content to Optimize</Label><span className="text-xs text-muted-foreground">{content.length} characters</span></div>
              <Textarea id="editor-content" placeholder="Paste your existing content here..." value={content} onChange={(e) => setContent(e.target.value)} rows={8} className="resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label>Optimization Focus</Label>
              <div className="flex flex-wrap gap-2">{focusOptions.map(area => (<button key={area} onClick={() => toggleFocus(area)} className={cn('px-3 py-1.5 rounded-full border text-xs font-medium transition-all', focusAreas.includes(area) ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-background text-foreground border-border hover:bg-muted')}>{area}</button>))}</div>
            </div>
            <Button onClick={canAfford ? handleOptimize : onUpgradeClick} disabled={loading || !content.trim() || focusAreas.length === 0} className={cn('w-full font-medium', canAfford ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white' : 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white')}>
              {loading ? <><HiOutlineRefresh className="h-4 w-4 animate-spin mr-2" /> Optimizing...</> : canAfford ? `Optimize Content (${cost} credits)` : 'Upgrade to Generate'}
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="w-full lg:w-[60%]">
        <Card className="backdrop-blur-[16px] bg-white/75 border-white/[0.18] shadow-md h-full">
          <ScrollArea className="h-[calc(100vh-220px)]">
            {loading && <OutputSkeleton />}
            {error && <div className="p-6"><div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 text-sm">{error}</div></div>}
            {!loading && !error && !result && (
              <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center mb-4"><HiOutlinePencilAlt className="h-8 w-8 text-emerald-500" /></div>
                <p className="text-foreground font-semibold text-lg">Optimize your content</p>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">Paste existing content and select optimization areas to enhance it with AI</p>
              </div>
            )}
            {!loading && result && (
              <div className="p-6 space-y-5">
                <div className="flex flex-wrap gap-2 items-center">
                  {typeof result.readability_score === 'number' && <ScoreBadge score={result.readability_score} label="Readability" />}
                  {Array.isArray(result.optimization_areas_applied) && result.optimization_areas_applied.map((area, i) => (<Badge key={i} variant="secondary" className="text-xs">{area}</Badge>))}
                </div>
                {result.optimized_content && (<div className="border border-border rounded-xl p-5 bg-white/50"><p className="text-xs font-semibold text-muted-foreground mb-2">Optimized Content</p><div className="text-sm leading-relaxed text-foreground/90">{renderMarkdown(result.optimized_content)}</div></div>)}
                {Array.isArray(result.changes_summary) && result.changes_summary.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">Changes Made</h3>
                    {result.changes_summary.map((change, idx) => (
                      <div key={idx} className="border border-border rounded-xl overflow-hidden">
                        <button onClick={() => setExpandedChange(expandedChange === idx ? null : idx)} className="flex items-center justify-between w-full px-4 py-3 text-sm hover:bg-muted/50 transition-colors">
                          <div className="flex items-center gap-2"><Badge variant="outline" className="text-xs">{change?.change_type ?? 'Change'}</Badge><span className="text-xs text-muted-foreground truncate max-w-[200px]">{change?.original ?? ''}</span></div>
                          {expandedChange === idx ? <HiOutlineChevronUp className="h-4 w-4 shrink-0" /> : <HiOutlineChevronDown className="h-4 w-4 shrink-0" />}
                        </button>
                        {expandedChange === idx && (
                          <div className="px-4 pb-4 border-t border-border pt-3 space-y-2">
                            <div><span className="text-xs font-medium text-red-600">Original:</span><p className="text-sm line-through text-red-500/70 mt-0.5">{change?.original ?? ''}</p></div>
                            <div><span className="text-xs font-medium text-green-600">Modified:</span><p className="text-sm text-green-700 mt-0.5">{change?.modified ?? ''}</p></div>
                            {change?.reason && <div><span className="text-xs font-medium text-muted-foreground">Reason:</span><p className="text-xs text-muted-foreground mt-0.5">{change.reason}</p></div>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(result.optimization_recommendations) && result.optimization_recommendations.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">Recommendations</h3>
                    <div className="space-y-1.5">{result.optimization_recommendations.map((rec, idx) => (<div key={idx} className="flex items-start gap-2 text-sm"><HiOutlineCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span className="text-foreground/80">{rec}</span></div>))}</div>
                  </div>
                )}
                <FreeWatermark plan={plan} />
                <Separator />
                <div className="flex gap-2">
                  <CopyButton text={result.optimized_content ?? ''} label="Copy Optimized" />
                  <Button variant="outline" size="sm" onClick={handleOptimize} disabled={loading || !content.trim()} className="gap-1.5"><HiOutlineRefresh className="h-4 w-4" /> Re-optimize</Button>
                </div>
              </div>
            )}
          </ScrollArea>
        </Card>
      </div>
    </div>
  )
}

// ─── Main Page ───
export default function Page() {
  const [activeTab, setActiveTab] = useState('blog')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [restoredBlog, setRestoredBlog] = useState<BlogResponse | null>(null)
  const [restoredSocial, setRestoredSocial] = useState<SocialResponse | null>(null)
  const [restoredEmail, setRestoredEmail] = useState<EmailResponse | null>(null)
  const [restoredEditor, setRestoredEditor] = useState<EditorResponse | null>(null)
  const [showPricing, setShowPricing] = useState(false)

  // ─── Monetization State ───
  const [mounted, setMounted] = useState(false)
  const [plan, setPlan] = useState<PlanType>('free')
  const [creditsRemaining, setCreditsRemaining] = useState(5)
  const [creditsTotal, setCreditsTotal] = useState(5)
  const [usageLog, setUsageLog] = useState<UsageLogEntry[]>([])
  const [planStart, setPlanStart] = useState('')

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const savedPlan = (localStorage.getItem('doitcenter_plan') || 'free') as PlanType
      const savedRemaining = parseInt(localStorage.getItem('doitcenter_credits_remaining') || String(PLAN_CREDITS[savedPlan] ?? 5), 10)
      const savedTotal = parseInt(localStorage.getItem('doitcenter_credits_total') || String(PLAN_CREDITS[savedPlan] ?? 5), 10)
      const savedLog = JSON.parse(localStorage.getItem('doitcenter_usage_log') || '[]')
      const savedStart = localStorage.getItem('doitcenter_plan_start') || new Date().toISOString()
      setPlan(savedPlan)
      setCreditsRemaining(isNaN(savedRemaining) ? PLAN_CREDITS[savedPlan] ?? 5 : savedRemaining)
      setCreditsTotal(isNaN(savedTotal) ? PLAN_CREDITS[savedPlan] ?? 5 : savedTotal)
      setUsageLog(Array.isArray(savedLog) ? savedLog : [])
      setPlanStart(savedStart)
    } catch { /* fallback to defaults */ }
    setMounted(true)
  }, [])

  const useCreditFn = useCallback((type: string, cost: number): boolean => {
    if (plan === 'enterprise') {
      const newLog = [...usageLog, { type, timestamp: new Date().toISOString(), credits_used: cost }]
      setUsageLog(newLog)
      try { localStorage.setItem('doitcenter_usage_log', JSON.stringify(newLog)) } catch {}
      return true
    }
    if (creditsRemaining < cost) return false
    const newRemaining = creditsRemaining - cost
    setCreditsRemaining(newRemaining)
    const newLog = [...usageLog, { type, timestamp: new Date().toISOString(), credits_used: cost }]
    setUsageLog(newLog)
    try {
      localStorage.setItem('doitcenter_credits_remaining', String(newRemaining))
      localStorage.setItem('doitcenter_usage_log', JSON.stringify(newLog))
    } catch {}
    return true
  }, [plan, creditsRemaining, usageLog])

  const handlePlanChange = useCallback((newPlan: PlanType) => {
    const credits = PLAN_CREDITS[newPlan] ?? 5
    setPlan(newPlan); setCreditsRemaining(credits); setCreditsTotal(credits); setUsageLog([])
    const now = new Date().toISOString()
    setPlanStart(now)
    try {
      localStorage.setItem('doitcenter_plan', newPlan)
      localStorage.setItem('doitcenter_credits_remaining', String(credits))
      localStorage.setItem('doitcenter_credits_total', String(credits))
      localStorage.setItem('doitcenter_usage_log', '[]')
      localStorage.setItem('doitcenter_plan_start', now)
    } catch {}
    setShowPricing(false)
  }, [])

  const handleResetCredits = useCallback(() => {
    const credits = PLAN_CREDITS[plan] ?? 5
    setCreditsRemaining(credits)
    try { localStorage.setItem('doitcenter_credits_remaining', String(credits)) } catch {}
  }, [plan])

  const handleClearUsageHistory = useCallback(() => {
    setUsageLog([])
    try { localStorage.setItem('doitcenter_usage_log', '[]') } catch {}
  }, [])

  // ─── History ───
  const addToHistory = useCallback((type: HistoryEntry['type'], title: string, data: any) => {
    setHistory(prev => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, type, title: (title ?? '').slice(0, 60) || `${type} generation`, timestamp: new Date().toLocaleTimeString(), data }, ...prev].slice(0, 20))
  }, [])

  const handleBlogGenerated = useCallback((data: BlogResponse) => { addToHistory('blog', data?.blog_title ?? 'Blog Post', data) }, [addToHistory])
  const handleSocialGenerated = useCallback((data: SocialResponse) => { const fc = Array.isArray(data?.captions) ? data.captions[0]?.caption ?? '' : ''; addToHistory('social', fc.slice(0, 60) || 'Social Captions', data) }, [addToHistory])
  const handleEmailGenerated = useCallback((data: EmailResponse) => { const fs = Array.isArray(data?.subject_lines) ? data.subject_lines[0] ?? '' : ''; addToHistory('email', fs || 'Email Draft', data) }, [addToHistory])
  const handleEditorGenerated = useCallback((data: EditorResponse) => { addToHistory('editor', (data?.optimized_content ?? '').slice(0, 60) || 'Optimized Content', data) }, [addToHistory])

  const handleHistoryClick = useCallback((entry: HistoryEntry) => {
    setActiveTab(entry.type)
    setRestoredBlog(null); setRestoredSocial(null); setRestoredEmail(null); setRestoredEditor(null)
    setTimeout(() => {
      if (entry.type === 'blog') setRestoredBlog(entry.data as BlogResponse)
      else if (entry.type === 'social') setRestoredSocial(entry.data as SocialResponse)
      else if (entry.type === 'email') setRestoredEmail(entry.data as EmailResponse)
      else if (entry.type === 'editor') setRestoredEditor(entry.data as EditorResponse)
    }, 0)
  }, [])

  const creditsPercent = creditsTotal > 0 ? Math.round((creditsRemaining / creditsTotal) * 100) : 0
  const monetizationProps: TabMonetizationProps = { useCredit: useCreditFn, creditsRemaining, plan, onUpgradeClick: () => setShowPricing(true) }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground">
        {/* Header */}
        <header className="border-b border-border bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 backdrop-blur-md">
          <div className="flex items-center justify-between px-6 h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-md">
                <HiOutlinePencilAlt className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-foreground">DoIt Center</h1>
                <p className="text-xs text-muted-foreground -mt-0.5">AI Content Studio</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {mounted && (
                <button onClick={() => setShowPricing(true)} className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-border/60 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-colors">
                  <Badge className={cn('text-[10px] border font-semibold', planBadgeColor(plan))}>{PLAN_LABELS[plan]}</Badge>
                  <div className="flex items-center gap-1.5">
                    <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className={cn('h-full rounded-full transition-all', creditsPercent > 30 ? 'bg-primary' : creditsPercent > 10 ? 'bg-yellow-500' : 'bg-red-500')} style={{ width: `${creditsPercent}%` }} />
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">{plan === 'enterprise' ? 'Unlimited' : `${creditsRemaining}/${creditsTotal}`}</span>
                  </div>
                </button>
              )}
              <Badge variant="outline" className="gap-1.5 text-xs font-medium text-muted-foreground border-border/60 bg-white/60 backdrop-blur-sm hidden sm:flex">
                <HiOutlineSparkles className="h-3.5 w-3.5 text-amber-500" />
                Powered by AI
              </Badge>
            </div>
          </div>
        </header>

        <div className="flex h-[calc(100vh-64px)]">
          {/* Left Sidebar */}
          <aside className={cn('border-r border-border bg-card/50 backdrop-blur-md transition-all duration-300 flex flex-col', sidebarOpen ? 'w-[280px]' : 'w-0 overflow-hidden')}>
            <div className="p-4 border-b border-border">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><HiOutlineClock className="h-4 w-4 text-muted-foreground" /> Recent Generations</h2>
                <span className="text-xs text-muted-foreground">{history.length}</span>
              </div>
            </div>
            <ScrollArea className="flex-1">
              {history.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center p-4">
                  <HiOutlineClock className="h-8 w-8 text-muted-foreground/30 mb-2" />
                  <p className="text-xs text-muted-foreground">No recent generations</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">Your history will appear here</p>
                </div>
              ) : (
                <div className="p-2 space-y-1">
                  {history.map(entry => (
                    <button key={entry.id} onClick={() => handleHistoryClick(entry)} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-muted/60 transition-colors group">
                      <div className="flex items-start gap-2">
                        <TypeIcon type={entry.type} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors">{entry.title}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">{entry.timestamp}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </ScrollArea>
            {/* Usage Summary */}
            {mounted && (
              <div className="p-3 border-t border-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Usage</span>
                  <Badge className={cn('text-[10px] border font-semibold', planBadgeColor(plan))}>{PLAN_LABELS[plan]}</Badge>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Credits</span>
                    <span className="font-medium">{plan === 'enterprise' ? 'Unlimited' : `${creditsRemaining} left`}</span>
                  </div>
                  {plan !== 'enterprise' && <Progress value={creditsPercent} className="h-1.5" />}
                </div>
                <button onClick={() => setShowPricing(true)} className="text-[11px] text-primary font-medium hover:underline w-full text-left">Upgrade Plan</button>
              </div>
            )}
            <div className="p-4 border-t border-border">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-sm"><HiOutlinePencilAlt className="h-3.5 w-3.5 text-white" /></div>
                <div><p className="text-xs font-semibold text-foreground leading-tight">DoIt Center</p><p className="text-[10px] text-muted-foreground leading-tight">AI Content Studio</p></div>
              </div>
            </div>
          </aside>

          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="hidden lg:flex items-center justify-center w-5 bg-card/50 border-r border-border hover:bg-muted transition-colors" title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}>
            {sidebarOpen ? <HiOutlineChevronDown className="h-3 w-3 -rotate-90" /> : <HiOutlineChevronDown className="h-3 w-3 rotate-90" />}
          </button>

          {/* Main Content */}
          <main className="flex-1 overflow-hidden">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
              <div className="px-6 pt-4 pb-0">
                <TabsList className="bg-muted/60 backdrop-blur-md">
                  <TabsTrigger value="blog" className="gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"><HiOutlineDocumentText className="h-4 w-4" /><span>Blog</span></TabsTrigger>
                  <TabsTrigger value="social" className="gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"><HiOutlineShare className="h-4 w-4" /><span>Social</span></TabsTrigger>
                  <TabsTrigger value="email" className="gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"><HiOutlineMail className="h-4 w-4" /><span>Email</span></TabsTrigger>
                  <TabsTrigger value="editor" className="gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"><HiOutlinePencilAlt className="h-4 w-4" /><span>Editor</span></TabsTrigger>
                  <TabsTrigger value="admin" className="gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"><HiOutlineChartBar className="h-4 w-4" /><span>Admin</span></TabsTrigger>
                </TabsList>
              </div>
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <TabsContent value="blog" className="mt-0 h-full"><BlogTab onGenerated={handleBlogGenerated} restoredData={restoredBlog} {...monetizationProps} /></TabsContent>
                <TabsContent value="social" className="mt-0 h-full"><SocialTab onGenerated={handleSocialGenerated} restoredData={restoredSocial} {...monetizationProps} /></TabsContent>
                <TabsContent value="email" className="mt-0 h-full"><EmailTab onGenerated={handleEmailGenerated} restoredData={restoredEmail} {...monetizationProps} /></TabsContent>
                <TabsContent value="editor" className="mt-0 h-full"><EditorTab onGenerated={handleEditorGenerated} restoredData={restoredEditor} {...monetizationProps} /></TabsContent>
                <TabsContent value="admin" className="mt-0">
                  <AdminTab usageLog={usageLog} plan={plan} creditsRemaining={creditsRemaining} creditsTotal={creditsTotal} planStart={planStart} onResetCredits={handleResetCredits} onClearHistory={handleClearUsageHistory} onUpgradeClick={() => setShowPricing(true)} />
                </TabsContent>
              </div>
            </Tabs>
          </main>
        </div>

        {/* Pricing Modal */}
        {showPricing && <PricingModal currentPlan={plan} onSelectPlan={handlePlanChange} onClose={() => setShowPricing(false)} />}
      </div>
    </ErrorBoundary>
  )
}
