import { Response } from 'express';
import Joi from 'joi';
import { ComplaintService } from '../services/complaint.service.js';
import { ComplaintCategoryModel } from '../models/ComplaintCategory.js';
import { AttachmentType } from '../models/Complaint.js';
import { getStringParam } from '../utils/asyncHandler.js';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { joiPhoneValidator } from '../utils/phoneValidation.js';

const COMPLAINT_ACCESS_ROLES = ['admin', 'COMPLAINT_OFFICER'];

const citizenContactSchema = Joi.object({
  name: Joi.string().required(),
  phone: Joi.string().required().custom(joiPhoneValidator),
  email: Joi.string().email().optional(),
});

const committeeMemberSchema = Joi.object({
  name: Joi.string().required(),
  role: Joi.string().optional(),
  contact: Joi.string().optional().allow('', null).custom(joiPhoneValidator),
});

const createComplaintSchema = Joi.object({
  citizen_contact: citizenContactSchema.required(),
  description: Joi.string().required().min(10),
  location: Joi.object({
    address: Joi.string().required(),
    sub_county: Joi.string().optional(),
    ward: Joi.string().optional(),
    village: Joi.string().optional(),
    coordinates: Joi.array().items(Joi.number()).optional(),
  }).required(),
  category_id: Joi.string().uuid().optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent').optional(),
  department_id: Joi.string().uuid().optional(),
});

const updateComplaintSchema = Joi.object({
  citizen_contact: citizenContactSchema.optional(),
  description: Joi.string().optional().min(10),
  location: Joi.object({
    address: Joi.string().required(),
    sub_county: Joi.string().optional(),
    ward: Joi.string().optional(),
    village: Joi.string().optional(),
    coordinates: Joi.array().items(Joi.number()).optional(),
  }).optional(),
  category_id: Joi.string().uuid().optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent').optional(),
  department_id: Joi.string().uuid().optional(),
});

const updateHandlingInfoSchema = Joi.object({
  committee_members: Joi.array().items(committeeMemberSchema).optional(),
  handling_notes: Joi.string().optional(),
});

const resolveComplaintSchema = Joi.object({
  resolution_details: Joi.string().required().min(10),
  documents: Joi.array().items(
    Joi.object({
      file_path: Joi.string().required(),
      description: Joi.string().optional(),
    })
  ).optional(),
});

const categorySchema = Joi.object({
  name: Joi.string().required().min(2).max(100),
  description: Joi.string().optional(),
  is_active: Joi.boolean().optional(),
  display_order: Joi.number().integer().optional(),
});

const ERROR_MAP: Record<string, number> = {
  'User is not a staff member': 403,
  'Complaint not found': 404,
  'Committee member not found': 404,
};

function getErrorStatus(message: string, defaultStatus: number): number {
  for (const [key, status] of Object.entries(ERROR_MAP)) {
    if (message.startsWith(key)) return status;
  }
  return defaultStatus;
}

function checkComplaintAccess(req: AuthRequest, res: Response): boolean {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Please log in to access complaints.' });
    return false;
  }
  if (user.role === 'admin') return true;
  if (user.staffRoles?.some(role => COMPLAINT_ACCESS_ROLES.includes(role))) return true;
  res.status(403).json({ error: 'You do not have permission to manage complaints. Contact your administrator.' });
  return false;
}

function formatJoiError(detail: Joi.ValidationErrorItem): string {
  const field = detail.path.join('.');
  const fieldLabel = field.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  switch (detail.type) {
    case 'any.required':
      return `${fieldLabel} is required.`;
    case 'string.min':
      return `${fieldLabel} must be at least ${detail.context?.limit} characters.`;
    case 'string.max':
      return `${fieldLabel} must be at most ${detail.context?.limit} characters.`;
    case 'string.email':
      return `${fieldLabel} must be a valid email address.`;
    case 'string.empty':
      return `${fieldLabel} cannot be empty.`;
    default:
      return `${fieldLabel}: ${detail.message}`;
  }
}

export const ComplaintController = {
  async create(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const { error, value } = createComplaintSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.createComplaint(value, userId);

      res.status(201).json({ complaint });
    } catch (err: any) {
      console.error('Create complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async list(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const { status, department_id, category_id, priority } = req.query;
      const user = req.user!;

      const complaints = await ComplaintService.listComplaints({
        status: status as any,
        department_id: department_id as string,
        category_id: category_id as string,
        priority: priority as string,
        userId: user.id,
        userRole: user.role,
        staffRoles: user.staffRoles,
      });

      res.json({ complaints });
    } catch (err: any) {
      console.error('List complaints error:', err);
      res.status(500).json({ error: 'Failed to load complaints. Please try again.' });
    }
  },

  async getFilterCounts(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const counts = await ComplaintService.getFilterCounts();
      res.json(counts);
    } catch (err: any) {
      console.error('Get filter counts error:', err);
      res.status(500).json({ error: 'Failed to load filter counts.' });
    }
  },

  async getById(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const complaint = await ComplaintService.getComplaint(complaintId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Get complaint error:', err);
      const status = getErrorStatus(err.message, 500);
      res.status(status).json({ error: err.message });
    }
  },

  async update(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const { error, value } = updateComplaintSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.updateComplaint(complaintId, value, userId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Update complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async updateHandlingInfo(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const { error, value } = updateHandlingInfoSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.updateHandlingInfo(complaintId, value, userId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Update handling info error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async addCommitteeMember(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const { error, value } = committeeMemberSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.addCommitteeMember(complaintId, value, userId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Add committee member error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async removeCommitteeMember(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);
      const memberIndex = parseInt(getStringParam(req.params.memberIndex));

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      if (isNaN(memberIndex) || memberIndex < 0) {
        return res.status(400).json({ error: 'Invalid committee member selection.' });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.removeCommitteeMember(complaintId, memberIndex, userId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Remove committee member error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async updateCommitteeMember(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);
      const memberIndex = parseInt(getStringParam(req.params.memberIndex));

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      if (isNaN(memberIndex) || memberIndex < 0) {
        return res.status(400).json({ error: 'Invalid committee member selection.' });
      }

      const { error, value } = committeeMemberSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.updateCommitteeMember(complaintId, memberIndex, value, userId);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Update committee member error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async delete(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);
      const user = req.user!;

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const reason = req.body.reason;
      await ComplaintService.deleteComplaint(complaintId, user.id, reason);
      res.json({ message: 'Complaint deleted successfully' });
    } catch (err: any) {
      console.error('Delete complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async restore(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);
      const user = req.user;

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      if (!user || user.role !== 'admin') {
        return res.status(403).json({ error: 'Only administrators can restore deleted complaints.' });
      }

      await ComplaintService.restoreComplaint(complaintId);
      res.json({ message: 'Complaint restored successfully' });
    } catch (err: any) {
      console.error('Restore complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async getDeleted(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const deleted = await ComplaintService.getDeletedComplaints();
      res.json({ complaints: deleted });
    } catch (err: any) {
      console.error('Get deleted complaints error:', err);
      res.status(500).json({ error: 'Failed to load deleted complaints.' });
    }
  },

  async resolve(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      if (req.user!.role === 'admin') {
        return res.status(403).json({ error: 'Only Complaint Officers can resolve complaints. Administrators can close resolved complaints.' });
      }

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const { error, value } = resolveComplaintSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const userId = req.user!.id;
      const complaint = await ComplaintService.resolveComplaint(
        complaintId,
        value.resolution_details,
        userId,
        value.documents
      );
      res.json({ complaint });
    } catch (err: any) {
      console.error('Resolve complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async close(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);

      if (isNaN(complaintId)) {
        return res.status(400).json({ error: 'The complaint ID is invalid.' });
      }

      const userId = req.user!.id;
      const userRole = req.user!.role;
      const { comment } = req.body || {};

      const complaint = await ComplaintService.closeComplaint(complaintId, userId, userRole, comment);
      res.json({ complaint });
    } catch (err: any) {
      console.error('Close complaint error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async getStats(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const { department_id } = req.query;
      const stats = await ComplaintService.getStats(department_id as string);
      res.json({ stats });
    } catch (err: any) {
      console.error('Get stats error:', err);
      res.status(500).json({ error: 'Failed to load complaint statistics.' });
    }
  },

  async getCategories(req: AuthRequest, res: Response) {
    try {
      const categories = await ComplaintService.getCategories();
      res.json({ categories });
    } catch (err: any) {
      console.error('Get categories error:', err);
      res.status(500).json({ error: 'Failed to load categories.' });
    }
  },

  async createCategory(req: AuthRequest, res: Response) {
    try {
      const canManageCategories = req.user?.role === 'admin' ||
        req.user?.staffRoles?.includes('COMPLAINT_OFFICER');

      if (!canManageCategories) {
        return res.status(403).json({ error: 'Only administrators or complaint officers can create categories.' });
      }

      const { error, value } = categorySchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const existing = await ComplaintCategoryModel.findByName(value.name);
      if (existing) {
        return res.status(400).json({ error: 'A category with this name already exists.' });
      }

      const category = await ComplaintCategoryModel.create(value);
      res.status(201).json({ category });
    } catch (err: any) {
      console.error('Create category error:', err);
      res.status(400).json({ error: 'Failed to create category. Please try again.' });
    }
  },

  async updateCategory(req: AuthRequest, res: Response) {
    try {
      if (req.user?.role !== 'admin') {
        return res.status(403).json({ error: 'Only administrators can update categories.' });
      }

      const id = getStringParam(req.params.id);
      const { error, value } = categorySchema.validate(req.body, { abortEarly: false });
      if (error) {
        return res.status(400).json({ error: formatJoiError(error.details[0]) });
      }

      const category = await ComplaintCategoryModel.update(id, value);
      if (!category) {
        return res.status(404).json({ error: 'Category not found.' });
      }
      res.json({ category });
    } catch (err: any) {
      console.error('Update category error:', err);
      res.status(400).json({ error: 'Failed to update category. Please try again.' });
    }
  },

  async deleteCategory(req: AuthRequest, res: Response) {
    try {
      if (req.user?.role !== 'admin') {
        return res.status(403).json({ error: 'Only administrators can delete categories.' });
      }

      const id = getStringParam(req.params.id);
      await ComplaintCategoryModel.deactivate(id);
      res.json({ message: 'Category deactivated successfully' });
    } catch (err: any) {
      console.error('Delete category error:', err);
      res.status(400).json({ error: 'Failed to delete category. Please try again.' });
    }
  },

  async uploadAttachment(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const id = getStringParam(req.params.id);
      const complaintId = parseInt(id);
      const file = (req as any).file;

      if (!file) {
        return res.status(400).json({ error: 'Please select a file to upload.' });
      }

      const { description, type } = req.body;
      const validTypes: AttachmentType[] = ['submission', 'resolution', 'supporting_evidence', 'other'];
      const attachmentType: AttachmentType = validTypes.includes(type) ? type : 'submission';

      const userId = req.user!.id;
      const attachment = await ComplaintService.addAttachment(
        complaintId,
        `/uploads/complaints/${complaintId}/${file.filename}`,
        description || '',
        attachmentType,
        userId
      );

      res.status(201).json({ attachment });
    } catch (err: any) {
      console.error('Upload attachment error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },

  async deleteAttachment(req: AuthRequest, res: Response) {
    try {
      if (!checkComplaintAccess(req, res)) return;

      const user = req.user!;

      const attachmentId = getStringParam(req.params.attachmentId);
      const id = parseInt(attachmentId);

      if (isNaN(id)) {
        return res.status(400).json({ error: 'The attachment ID is invalid.' });
      }

      const complaintId = parseInt(getStringParam(req.params.id));
      await ComplaintService.deleteAttachment(complaintId, id, user.id);
      res.json({ message: 'Attachment deleted successfully' });
    } catch (err: any) {
      console.error('Delete attachment error:', err);
      const status = getErrorStatus(err.message, 400);
      res.status(status).json({ error: err.message });
    }
  },
};