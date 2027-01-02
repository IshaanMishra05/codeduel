package com.codeduel.codeduel.service;

import com.codeduel.codeduel.dto.request.ProblemRequest;
import com.codeduel.codeduel.dto.response.ProblemResponse;
import com.codeduel.codeduel.entity.Problem;
import com.codeduel.codeduel.repository.ProblemRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.sql.SQLException;
import java.util.List;

@Service
public class ProblemService {
    private final ProblemRepository problemRepository;
    private final JdbcClient db;

    public ProblemService(ProblemRepository problemRepository, JdbcClient db) {
        this.problemRepository = problemRepository;
        this.db = db;
    }

    public List<ProblemResponse> getAllProblems() {
        return problemRepository.findAll()
                .stream().map(this::toProblemResponse)
                .toList();
    }

    public ProblemResponse getById(long id) {
        return problemRepository.findById(id)
                .map(this::toProblemResponse)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Problem not found"));
    }

    public ProblemResponse create(ProblemRequest problemRequest) {
        Problem problem = new Problem();
        problem.setTitle(problemRequest.title());
        problem.setDescription(problemRequest.description());
        problem.setLanguage(problemRequest.language());
        problem.setDifficulty(problemRequest.difficulty());
        problemRepository.save(problem);
        return toProblemResponse(problem);
    }

    public enum Deletion { DELETED, NOT_FOUND, IN_USE }

    public Deletion delete(long id) {
        // Let the foreign keys arbitrate concurrent references in the same statement.
        try {
            int removed = db.sql("DELETE FROM problems WHERE id = ?").param(id).update();
            return removed == 0 ? Deletion.NOT_FOUND : Deletion.DELETED;
        } catch (DataIntegrityViolationException ex) {
            if (ex.getMostSpecificCause() instanceof SQLException sql && "23503".equals(sql.getSQLState()))
                return Deletion.IN_USE;
            throw ex;
        }
    }

    private ProblemResponse toProblemResponse(Problem problem) {
        ProblemResponse response = new ProblemResponse();
        response.setId(problem.getId());
        response.setTitle(problem.getTitle());
        response.setDescription(problem.getDescription());
        response.setLanguage(problem.getLanguage());
        response.setDifficulty(problem.getDifficulty());
        response.setCreatedBy(problem.getCreatedBy() != null ? problem.getCreatedBy().getUsername() : null);
        return response;
    }
}
