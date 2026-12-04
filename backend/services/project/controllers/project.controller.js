import redis from "../../../shared/redis/redis.js";
import Project from "../models/project.model.js";

// Create Project
export const createProject = async (req,res) => {
    try {
        const userId = req.headers["x-user-id"];
        if (!userId) return res.status(401).json({success: false,message: "User ID is required",});

        const {name, description}=req.body;
        const project = await Project.create({
            owner: userId,
            name,
            description
        });

        // implementing redis
        const key=`projects-${userId}`;

        await redis.del(key);

        return res.status(201).json({success: true,project});
    
    } catch (error) {
        return res.status(500).json({success: false,message: error.message});
    }
}


// Get all projects
export const getProjects = async (req, res) => {
  try {
    const userId =req.headers["x-user-id"];

    if (!userId) return res.status(401).json({success: false,message: "User ID is required"});

    // store the projcts in redis also
    const key=`projects-${userId}`;
    let result=await redis.get(key);
    if(result){
        return res.status(200).json(JSON.parse(result));
    }

    const projects =await Project.find({owner: userId}).sort({updatedAt: -1,});

    await redis.set(key,JSON.stringify(projects));

    return res.status(200).json(projects);

  } catch (error) {
    return res.status(500).json({success: false,message: error.message});
  }
};


// Get project by id
export const getProjectById = async (req, res) => {
  try {
    const userId =req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({success: false,message: "User ID is required"});
    }

    const project =await Project.findOne({_id: req.params.id,owner: userId});

    if (!project) {
      return res.status(404).json({success: false,message: "Project not found"});
    }

    project.lastOpenedAt =new Date();

    await project.save();

    return res.json({success: true,project});
  } catch (error) {
    return res.status(500).json({success: false,message: error.message});
  }
};


// Get Starred Projects
export const getStarredProjects = async (req, res) => {
  try {
    const userId =req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({success: false,message: "User ID is required"});
    }

    // implementing redis
    const key=`starred-projects-v2-${userId}`;
    let result=await redis.get(key);
    if(result){
        return res.status(200).json(JSON.parse(result));
    }

    const projects =await Project.find({owner: userId,starred: true}).sort({updatedAt: -1});

    await redis.set(key,JSON.stringify(projects));

    return res.json({success: true,projects,});

  } catch (error) {
    return res.status(500).json({success: false,message: error.message});
  }
};


// Toggle Starred
export const toggleProjectStar = async (req, res) => {
  try {
    const userId =req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({success: false,message: "User ID is required"});
    }

    const project =await Project.findOne({_id: req.params.id,owner: userId});

    if (!project) {
      return res.status(404).json({success: false,message: "Project not found"});
    }

    project.starred =!project.starred;

    await project.save();

    const key=`starred-projects-v2-${userId}`;
    await redis.del(key);
    await redis.del(`projects-${userId}`)

    return res.json({
      success: true,
      message:
        project.starred
          ? "Project starred successfully"
          : "Project unstarred successfully",

      project,
    });

  } catch (error) {
    return res.status(500).json({success: false,message: error.message});
  }
};


// Delete Project
export const deleteProject = async (req, res) => {
  try {
    const userId =req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({success: false,message: "User ID is required"});
    }

    const project =await Project.findOneAndDelete({_id: req.params.id,owner: userId});

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    await redis.del(`projects-${userId}`, `starred-projects-v2-${userId}`);

    return res.json({
      success: true,
      message: "Project deleted successfully",
      projectId: project._id,
    });

  } catch (error) {
    return res.status(500).json({success: false,message: error.message});
  }
};
