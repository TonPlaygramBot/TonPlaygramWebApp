import mongoose from 'mongoose';

const friendRequestSchema = new mongoose.Schema({
  from: { type: mongoose.Schema.Types.Mixed, required: true },
  to: { type: mongoose.Schema.Types.Mixed, required: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected'],
    default: 'pending'
  },
  directoryOnly: { type: Boolean, default: false },
  directorySender: { type: mongoose.Schema.Types.ObjectId },
  directoryRecipient: { type: mongoose.Schema.Types.ObjectId },
  createdAt: { type: Date, default: Date.now }
});

friendRequestSchema.index({ from: 1, to: 1 }, { unique: true });
friendRequestSchema.index({ directorySender:1,status:1 }, {sparse:true});
friendRequestSchema.index({ directoryRecipient:1,status:1 }, {sparse:true});

export default mongoose.model('FriendRequest', friendRequestSchema);
