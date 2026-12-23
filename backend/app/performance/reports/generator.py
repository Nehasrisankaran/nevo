from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.platypus.flowables import HRFlowable
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from io import BytesIO

from app.performance.schemas.performance_report import PerformanceReportContext, OrganizationPerformanceContext
from app.performance.reports.styles import get_fanam_styles

class PerformanceReportPDFGenerator:
    def __init__(self):
        self.styles = get_fanam_styles()

    def generate_employee_report(self, context: PerformanceReportContext) -> bytes:
        buffer = BytesIO()
        doc = SimpleDocTemplate(
            buffer, 
            pagesize=letter,
            rightMargin=72, leftMargin=72,
            topMargin=72, bottomMargin=72
        )
        
        story = []
        
        # 1. Header
        story.append(Paragraph("Fanam PM", self.styles['WMTitle']))
        story.append(Paragraph("Performance & Goal Intelligence Report", self.styles['WMHeading2']))
        
        # Profile
        profile_data = [
            ["Employee:", context.employee.name],
            ["Role:", context.employee.role or "N/A"],
            ["Department:", context.employee.department_name or "N/A"],
            ["Manager:", context.employee.manager_name or "N/A"],
            ["Review Period:", context.review_period]
        ]
        
        t = Table(profile_data, colWidths=[100, 300])
        t.setStyle(TableStyle([
            ('FONTNAME', (0,0), (0,-1), 'Helvetica-Bold'),
            ('TEXTCOLOR', (0,0), (-1,-1), colors.HexColor("#0F172A")),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        story.append(t)
        story.append(Spacer(1, 20))
        
        # 2. Official Metrics
        story.append(Paragraph("Overall Performance Score", self.styles['WMHeading2']))
        score = context.metrics.score_normalized if context.metrics else 0.0
        story.append(Paragraph(f"{score:.1f} / 100", self.styles['WMTitle']))
        story.append(Paragraph("Calculated by Fanam PM Metrics Engine", self.styles['WMAlert']))
        
        # KPIs Table
        kpi_data = [
            ["Metric", "Value"],
            ["Goal Achievement", f"{context.metrics.goal_metrics.goal_completion_rate if context.metrics else 0}%"],
            ["Task Completion", f"{context.metrics.task_metrics.completion_rate if context.metrics else 0}%"],
            ["On-Time Delivery", f"{context.metrics.sprint_metrics.on_time_rate if context.metrics else 0}%"]
        ]
        t_kpi = Table(kpi_data, colWidths=[200, 100])
        t_kpi.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (1,0), colors.HexColor("#F1F5F9")),
            ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
            ('ALIGN', (1,0), (1,-1), 'RIGHT'),
            ('LINEBELOW', (0,0), (-1,0), 1, colors.HexColor("#CBD5E1")),
            ('LINEBELOW', (0,1), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
            ('TOPPADDING', (0,0), (-1,-1), 8),
            ('BOTTOMPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t_kpi)
        story.append(Spacer(1, 20))
        
        # 3. AI Analysis
        if context.ai_analysis:
            story.append(Paragraph("AI-Assisted Performance Analysis", self.styles['WMHeading2']))
            story.append(Paragraph("Evidence-backed analysis generated from Fanam PM performance data.", self.styles['WMAlert']))
            
            story.append(Paragraph("Executive Summary", self.styles['WMHeading3']))
            story.append(Paragraph(context.ai_analysis.executive_summary, self.styles['WMNormal']))
            
            if context.ai_analysis.strengths:
                story.append(Paragraph("Strengths", self.styles['WMHeading3']))
                for s in context.ai_analysis.strengths:
                    story.append(Paragraph(f"• {s}", self.styles['WMList']))
                    
            if context.ai_analysis.areas_for_attention:
                story.append(Paragraph("Areas for Attention", self.styles['WMHeading3']))
                for a in context.ai_analysis.areas_for_attention:
                    story.append(Paragraph(f"• {a}", self.styles['WMList']))
                    
            story.append(Spacer(1, 20))

        # 4. Goals
        story.append(Paragraph("Current Goals", self.styles['WMHeading2']))
        if not context.goals:
            story.append(Paragraph("No goals have been assigned for this review period.", self.styles['WMAlert']))
        else:
            for g in context.goals:
                # Need to use dict access if it's passed as a dict, or attribute if model
                title = g.title if hasattr(g, 'title') else g.get('title', 'Unknown')
                progress = g.current_value if hasattr(g, 'current_value') else g.get('current_value', 0)
                status = getattr(g.status, 'value', str(g.status)) if hasattr(g, 'status') else g.get('status', '')
                
                story.append(Paragraph(f"{title}", self.styles['WMHeading3']))
                story.append(Paragraph(f"Progress: {progress}% | Status: {status.capitalize()}", self.styles['WMNormal']))
                
                desc = g.description if hasattr(g, 'description') else g.get('description', '')
                if desc:
                    story.append(Paragraph(desc, self.styles['WMNormal']))
                story.append(Spacer(1, 10))
                
        # 5. Work Summary
        story.append(Paragraph("Overall Work Summary", self.styles['WMHeading2']))
        work = context.work_summary
        work_data = [
            ["Completed Tasks", str(work.completed_tasks)],
            ["In Progress", str(work.in_progress_tasks)],
            ["Pending", str(work.pending_tasks)],
            ["Delayed", str(work.delayed_tasks)]
        ]
        t_work = Table(work_data, colWidths=[200, 100])
        t_work.setStyle(TableStyle([
            ('FONTNAME', (0,0), (-1,-1), 'Helvetica'),
            ('ALIGN', (1,0), (1,-1), 'RIGHT'),
            ('LINEBELOW', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        story.append(t_work)
        story.append(Spacer(1, 30))
        
        # 6. Manager Review Section
        if context.manager_review:
            story.append(Paragraph("Manager Review", self.styles['WMHeading2']))
            
            manager_review = context.manager_review if isinstance(context.manager_review, dict) else context.manager_review.__dict__
            
            if manager_review.get('performance_comments'):
                story.append(Paragraph("Performance Comments", self.styles['WMHeading3']))
                story.append(Paragraph(manager_review['performance_comments'], self.styles['WMNormal']))
                story.append(Spacer(1, 10))
                
            if manager_review.get('strengths'):
                story.append(Paragraph("Strengths", self.styles['WMHeading3']))
                story.append(Paragraph(manager_review['strengths'], self.styles['WMNormal']))
                story.append(Spacer(1, 10))
                
            if manager_review.get('areas_for_improvement'):
                story.append(Paragraph("Areas for Improvement", self.styles['WMHeading3']))
                story.append(Paragraph(manager_review['areas_for_improvement'], self.styles['WMNormal']))
                story.append(Spacer(1, 10))
                
            if manager_review.get('manager_rating'):
                story.append(Paragraph(f"Manager Rating: {manager_review['manager_rating']}", self.styles['WMHeading3']))
                story.append(Spacer(1, 20))
        else:
            story.append(Paragraph("Manager Review", self.styles['WMHeading2']))
            story.append(Spacer(1, 10))
            story.append(Paragraph("Manager Feedback:", self.styles['WMNormal']))
            story.append(Spacer(1, 40))
            story.append(HRFlowable(width=400, color=colors.HexColor("#CBD5E1")))
            story.append(Spacer(1, 20))
            story.append(HRFlowable(width=400, color=colors.HexColor("#CBD5E1")))
            story.append(Spacer(1, 40))
        
        sig_data = [
            ["Manager Name: ____________________", "Signature: ____________________"],
            ["Review Status: ____________________", "Date: ____________________"]
        ]
        t_sig = Table(sig_data, colWidths=[250, 250])
        t_sig.setStyle(TableStyle([
            ('FONTNAME', (0,0), (-1,-1), 'Helvetica'),
            ('TOPPADDING', (0,0), (-1,-1), 15),
            ('BOTTOMPADDING', (0,0), (-1,-1), 15),
        ]))
        story.append(t_sig)

        doc.build(story)
        return buffer.getvalue()
        
    def generate_organization_report(self, context: OrganizationPerformanceContext) -> bytes:
        buffer = BytesIO()
        doc = SimpleDocTemplate(
            buffer, 
            pagesize=letter,
            rightMargin=72, leftMargin=72,
            topMargin=72, bottomMargin=72
        )
        
        story = []
        
        story.append(Paragraph("Fanam PM", self.styles['WMTitle']))
        story.append(Paragraph("Organization Performance Report", self.styles['WMHeading2']))
        
        # KPIs
        story.append(Paragraph("Organization Overview", self.styles['WMHeading3']))
        kpis = context.kpis
        kpi_data = [
            ["Total Employees", str(kpis.total_employees)],
            ["Active Projects", str(kpis.active_projects)],
            ["Active Goals", str(kpis.active_goals)],
            ["Completed Goals", str(kpis.completed_goals)],
            ["Average Goal Progress", f"{kpis.average_goal_progress:.1f}%"],
            ["Average Performance Score", f"{kpis.average_performance_score:.1f}"]
        ]
        
        t = Table(kpi_data, colWidths=[200, 100])
        t.setStyle(TableStyle([
            ('LINEBELOW', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        story.append(t)
        story.append(Spacer(1, 20))
        
        # Departments
        story.append(Paragraph("Department Breakdown", self.styles['WMHeading3']))
        
        dept_data = [["Department", "Employees", "Goals", "Avg Progress"]]
        for d in context.departments:
            dept_data.append([
                d.department_name,
                str(d.employee_count),
                str(d.goal_count),
                f"{d.average_goal_progress:.1f}%"
            ])
            
        if len(dept_data) > 1:
            t_dept = Table(dept_data, colWidths=[150, 80, 80, 100])
            t_dept.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#F1F5F9")),
                ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
                ('LINEBELOW', (0,0), (-1,0), 1, colors.HexColor("#CBD5E1")),
                ('LINEBELOW', (0,1), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
                ('TOPPADDING', (0,0), (-1,-1), 6),
                ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ]))
            story.append(t_dept)
        else:
            story.append(Paragraph("No department data available.", self.styles['WMAlert']))
            
        doc.build(story)
        return buffer.getvalue()
